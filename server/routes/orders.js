const router = require('express').Router();
const { z } = require('zod');
const Order = require('../models/Order');
const Restaurant = require('../models/Restaurant');
const { protect } = require('../middleware/auth');
const { quote } = require('../lib/pricing');
const { placeOrder, transition } = require('../lib/orders');
const { parse, fail, checkId, objectId, text, optionalText } = require('../lib/http');

const cart = {
    restaurant: objectId,
    items: z.array(z.object({ menuItem: objectId, quantity: z.number().int().min(1).max(20) }))
        .min(1, 'Your cart is empty').max(30),
    usePoints: z.boolean().default(false),
    useMealCredit: z.boolean().default(false)
};
const toInput = ({ restaurant, items, ...rest }) => ({ restaurantId: restaurant, lines: items, ...rest });

router.use(protect);

router.post('/quote', async (req, res) => {
    const q = await quote(req.user, toInput(parse(z.object(cart), req.body)));
    const { restaurant, subscription, ...numbers } = q;
    res.json({ ...numbers, mealsLeft: subscription?.remainingMeals || 0, pointsBalance: req.user.rewardPoints });
});

router.post('/', async (req, res) => {
    const data = parse(z.object({ ...cart, deliveryAddress: text(300) }), req.body);
    res.status(201).json(await placeOrder(req.user, toInput(data)));
});

router.get('/myorders', async (req, res) => {
    const orders = await Order.find({ user: req.userId })
        .sort({ createdAt: -1 }).limit(50).populate('restaurant', 'name image');
    res.json(orders);
});

// Loads an order and works out how the signed-in user is connected to it.
async function loadOrder(req) {
    const order = await Order.findById(checkId(req.params.id));
    if (!order) fail(404, 'Order not found');
    const as = {
        customer: order.user.toString() === req.userId,
        kitchen: Boolean(await Restaurant.exists({ _id: order.restaurant, owner: req.userId })),
        rider: order.deliveryPartner?.toString() === req.userId,
        admin: req.user.role === 'admin'
    };
    // 404 rather than 403 so order ids cannot be probed.
    if (!Object.values(as).some(Boolean)) fail(404, 'Order not found');
    return { order, as };
}

router.get('/:id', async (req, res) => {
    const { order, as } = await loadOrder(req);
    await order.populate([
        { path: 'restaurant', select: 'name location image' },
        { path: 'deliveryPartner', select: 'name phone' }
    ]);
    res.json({ ...order.toObject(), isMine: as.customer });
});

router.put('/:id/cancel', async (req, res) => {
    const { order, as } = await loadOrder(req);
    if (!as.customer) fail(403, 'Only the customer can cancel this order');
    if (order.status !== 'pending') fail(409, 'The kitchen has already started on this order');
    res.json(await transition(order, 'cancelled'));
});

const KITCHEN_MOVES = { pending: ['preparing', 'cancelled'] };
const RIDER_MOVES = { preparing: ['picked_up'], picked_up: ['on_the_way'], on_the_way: ['delivered'] };

router.put('/:id/status', async (req, res) => {
    const { status } = parse(z.object({ status: z.enum(Order.STATUSES) }), req.body);
    const { order, as } = await loadOrder(req);
    const allowed = [
        ...(as.kitchen || as.admin ? KITCHEN_MOVES[order.status] || [] : []),
        ...(as.rider || as.admin ? RIDER_MOVES[order.status] || [] : [])
    ];
    if (!as.kitchen && !as.rider && !as.admin) fail(403, 'Your account cannot update this order');
    if (!allowed.includes(status)) fail(409, `An order that is ${order.status.replace(/_/g, ' ')} cannot be moved to ${status.replace(/_/g, ' ')}`);
    res.json(await transition(order, status));
});

router.post('/:id/review', async (req, res) => {
    const data = parse(z.object({ rating: z.number().int().min(1).max(5), comment: optionalText(400) }), req.body);
    const { order, as } = await loadOrder(req);
    if (!as.customer) fail(403, 'Only the customer can review this order');

    const reviewed = await Order.findOneAndUpdate(
        { _id: order._id, status: 'delivered', 'review.rating': { $exists: false } },
        { review: { ...data, at: new Date() } },
        { returnDocument: 'after' }
    );
    if (!reviewed) fail(409, 'You can review a delivered order once');

    // Running average, computed in the database so two reviews cannot overwrite each other.
    await Restaurant.updateOne({ _id: order.restaurant }, [{
        $set: {
            rating: { $round: [{ $divide: [
                { $add: [{ $multiply: [{ $ifNull: ['$rating', 0] }, { $ifNull: ['$ratingCount', 0] }] }, data.rating] },
                { $add: [{ $ifNull: ['$ratingCount', 0] }, 1] }
            ] }, 2] },
            ratingCount: { $add: [{ $ifNull: ['$ratingCount', 0] }, 1] }
        }
    }], { updatePipeline: true });
    res.status(201).json(reviewed);
});

module.exports = router;
