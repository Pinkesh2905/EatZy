const { Server } = require('socket.io');
const mongoose = require('mongoose');
const { userFromToken } = require('./middleware/auth');
const { allowedOrigins } = require('./config/env');
const Order = require('./models/Order');
const Restaurant = require('./models/Restaurant');
const GroupOrder = require('./models/GroupOrder');

let io;

// Only people connected to an order may follow it.
async function canSeeOrder(user, orderId) {
    if (!mongoose.isValidObjectId(orderId)) return false;
    const order = await Order.findById(orderId).select('user restaurant deliveryPartner');
    if (!order) return false;
    const me = user._id.toString();
    if (user.role === 'admin' || order.user.toString() === me || order.deliveryPartner?.toString() === me) return true;
    return Boolean(await Restaurant.exists({ _id: order.restaurant, owner: user._id }));
}

function init(server) {
    io = new Server(server, { cors: { origin: allowedOrigins() } });

    io.use(async (socket, next) => {
        try {
            const user = await userFromToken(socket.handshake.auth?.token);
            if (!user) return next(new Error('unauthorized'));
            socket.data.user = user;
            next();
        } catch (error) {
            next(error);
        }
    });

    io.on('connection', async (socket) => {
        const { user } = socket.data;
        const guard = (handler) => async (arg) => {
            try { await handler(arg); } catch (error) { console.error(error); }
        };

        socket.on('join_order', guard(async (id) => {
            if (await canSeeOrder(user, id)) socket.join(`order:${id}`);
        }));
        socket.on('leave_order', (id) => socket.leave(`order:${id}`));
        socket.on('join_group', guard(async (code) => {
            if (typeof code === 'string' && await GroupOrder.exists({ code })) socket.join(`group:${code}`);
        }));
        socket.on('leave_group', (code) => socket.leave(`group:${code}`));

        socket.join(`user:${user._id}`);
        if (user.role === 'delivery_partner') socket.join('riders');
        if (user.role === 'restaurant_owner' || user.role === 'home_chef') {
            await guard(async () => {
                const kitchens = await Restaurant.find({ owner: user._id }).select('_id');
                kitchens.forEach((k) => socket.join(`kitchen:${k._id}`));
            })();
        }
    });

    return io;
}

// Tell everyone involved that an order changed. Riders only learn that the queue moved.
function emitOrder(order) {
    if (!io) return;
    const id = (v) => String(v?._id || v);
    const rooms = [`order:${order._id}`, `user:${id(order.user)}`, `kitchen:${id(order.restaurant)}`];
    if (order.deliveryPartner) rooms.push(`user:${id(order.deliveryPartner)}`);
    io.to(rooms).emit('order_updated', { _id: String(order._id), status: order.status });
    io.to('riders').emit('queue_changed');
}

function emitGroup(code) {
    io?.to(`group:${code}`).emit('group_updated', { code });
}

module.exports = { init, emitOrder, emitGroup };
