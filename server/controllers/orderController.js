const Order = require('../models/Order');
const User = require('../models/User');
const Restaurant = require('../models/Restaurant');
const { getIO } = require('../socket');

// @desc Create new order
// @route POST /api/orders
exports.createOrder = async (req, res) => {
    try {
        const { restaurant, items, totalPrice, deliveryAddress } = req.body;
        
        if (!items || items.length === 0) {
            return res.status(400).json({ message: 'No items in order' });
        }

        const order = await Order.create({
            user: req.user.id,
            restaurant,
            items,
            totalPrice,
            deliveryAddress
        });

        res.status(201).json(order);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// @desc Get user orders
// @route GET /api/orders/myorders
exports.getMyOrders = async (req, res) => {
    try {
        const orders = await Order.find({ user: req.user.id }).populate('restaurant', 'name');
        res.json(orders);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// @desc Get order by ID
// @route GET /api/orders/:id
exports.getOrderById = async (req, res) => {
    try {
        const order = await Order.findById(req.params.id).populate('restaurant', 'name owner');
        if (!order) return res.status(404).json({ message: 'Order not found' });

        const userId = req.user.id;
        const isCustomer = order.user.toString() === userId;
        const isOwner = order.restaurant && order.restaurant.owner && order.restaurant.owner.toString() === userId;
        const isRider = order.deliveryPartner && order.deliveryPartner.toString() === userId;
        if (!(isCustomer || isOwner || isRider || req.user.role === 'admin')) {
            return res.status(403).json({ message: 'Not authorized to view this order' });
        }

        res.json(order);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// @desc Update order status
// @route PUT /api/orders/:id/status
exports.updateOrderStatus = async (req, res) => {
    try {
        const { status } = req.body;
        if (!Order.schema.path('status').enumValues.includes(status)) {
            return res.status(400).json({ message: 'Invalid status' });
        }

        const existing = await Order.findById(req.params.id);
        if (!existing) return res.status(404).json({ message: 'Order not found' });

        // Restaurant owners and home chefs may only update orders for their own kitchen.
        if (['restaurant_owner', 'home_chef'].includes(req.user.role)) {
            const restaurant = await Restaurant.findById(existing.restaurant).select('owner');
            if (!restaurant || restaurant.owner.toString() !== req.user.id) {
                return res.status(403).json({ message: 'Not authorized to update this order' });
            }
        }

        const previousStatus = existing.status;
        existing.status = status;
        await existing.save();
        const order = await existing.populate('restaurant', 'name');

        // Emit real-time update
        const io = getIO();
        io.to(order._id.toString()).emit('order_updated', order);

        // Award points once, when the order first becomes delivered.
        if (status === 'delivered' && previousStatus !== 'delivered') {
            const user = await User.findById(order.user);
            if (user) {
                // Award 10% of total price as points
                const pointsToAward = Math.floor(order.totalPrice * 0.1);
                user.rewardPoints += pointsToAward;
                await user.save();
            }
        }

        res.json(order);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};
