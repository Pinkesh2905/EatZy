const Order = require('../models/Order');
const User = require('../models/User');
const Subscription = require('../models/Subscription');
const { quote, EARN_RATE } = require('./pricing');
const { emitOrder } = require('../socket');
const { fail } = require('./http');

async function placeOrder(user, input) {
    const q = await quote(user, input);

    // Take points and meal credit atomically, so two quick checkouts cannot spend them twice.
    if (q.pointsUsed) {
        const debited = await User.findOneAndUpdate(
            { _id: user._id, rewardPoints: { $gte: q.pointsUsed } },
            { $inc: { rewardPoints: -q.pointsUsed } }
        );
        if (!debited) fail(409, 'Your points balance changed. Please try again.');
    }
    let creditTaken = false;
    try {
        if (q.mealCredit) {
            const used = await Subscription.findOneAndUpdate(
                { _id: q.subscription._id, remainingMeals: { $gt: 0 } },
                { $inc: { remainingMeals: -1 } }
            );
            if (!used) fail(409, 'No meal credits left');
            creditTaken = true;
        }
        const order = await Order.create({
            user: user._id,
            restaurant: q.restaurant._id,
            items: q.items,
            subtotal: q.subtotal,
            deliveryFee: q.deliveryFee,
            mealCredit: q.mealCredit,
            pointsUsed: q.pointsUsed,
            totalPrice: q.totalPrice,
            deliveryAddress: input.deliveryAddress,
            statusHistory: [{ status: 'pending', at: new Date() }]
        });
        emitOrder(order);
        return order;
    } catch (error) {
        if (q.pointsUsed) await User.updateOne({ _id: user._id }, { $inc: { rewardPoints: q.pointsUsed } });
        if (creditTaken) await Subscription.updateOne({ _id: q.subscription._id }, { $inc: { remainingMeals: 1 } });
        throw error;
    }
}

// Move an order from its current status to a new one. The filter on the old status means
// rewards and refunds can only ever happen once.
async function transition(order, status) {
    const now = new Date();
    const set = { status };
    if (status === 'delivered') set.paymentStatus = 'completed';
    const updated = await Order.findOneAndUpdate(
        { _id: order._id, status: order.status },
        { $set: set, $push: { statusHistory: { status, at: now } } },
        { returnDocument: 'after' }
    );
    if (!updated) fail(409, 'This order was just updated. Refresh and try again.');

    if (status === 'delivered') {
        await User.updateOne({ _id: updated.user }, { $inc: { rewardPoints: Math.floor(updated.totalPrice * EARN_RATE) } });
    }
    if (status === 'cancelled') {
        if (updated.pointsUsed) await User.updateOne({ _id: updated.user }, { $inc: { rewardPoints: updated.pointsUsed } });
        if (updated.mealCredit) {
            await Subscription.updateOne({ user: updated.user, status: 'active' }, { $inc: { remainingMeals: 1 } });
        }
    }
    emitOrder(updated);
    return updated;
}

module.exports = { placeOrder, transition };
