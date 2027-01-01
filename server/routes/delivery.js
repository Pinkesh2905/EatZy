const router = require('express').Router();
const { z } = require('zod');
const Order = require('../models/Order');
const { protect, authorize } = require('../middleware/auth');
const { emitOrder } = require('../socket');
const { parse, fail, checkId } = require('../lib/http');

const PAYOUT = Number(process.env.RIDER_PAYOUT ?? 40); // what a rider earns per completed delivery
const ACTIVE = ['preparing', 'picked_up', 'on_the_way'];

router.use(protect, authorize('delivery_partner'));

router.get('/dashboard', async (req, res) => {
    // Midnight today in India (UTC+5:30, no daylight saving).
    const IST = 5.5 * 60 * 60 * 1000;
    const DAY = 24 * 60 * 60 * 1000;
    const since = new Date(Math.floor((Date.now() + IST) / DAY) * DAY - IST);

    const mine = { deliveryPartner: req.userId, status: 'delivered' };
    const [active, total, today, available] = await Promise.all([
        Order.find({ deliveryPartner: req.userId, status: { $in: ACTIVE } })
            .populate('restaurant', 'name location').populate('user', 'name phone'),
        Order.countDocuments(mine),
        Order.countDocuments({ ...mine, statusHistory: { $elemMatch: { status: 'delivered', at: { $gte: since } } } }),
        // No customer details until the rider has accepted the job.
        req.user.isOnline
            ? Order.find({ status: 'preparing', deliveryPartner: null }).sort({ createdAt: 1 }).limit(20)
                .select('restaurant totalPrice createdAt items.quantity').populate('restaurant', 'name location')
            : []
    ]);
    res.json({
        isOnline: req.user.isOnline,
        active,
        available,
        stats: { today, total, earningsToday: today * PAYOUT, earningsTotal: total * PAYOUT, payout: PAYOUT }
    });
});

router.put('/status', async (req, res) => {
    const { isOnline } = parse(z.object({ isOnline: z.boolean() }), req.body);
    req.user.isOnline = isOnline;
    await req.user.save();
    res.json({ isOnline });
});

router.post('/orders/:id/accept', async (req, res) => {
    if (!req.user.isOnline) fail(409, 'Go online to accept deliveries');
    // Atomic claim: only the first rider to ask gets the order.
    const order = await Order.findOneAndUpdate(
        { _id: checkId(req.params.id), status: 'preparing', deliveryPartner: null },
        { deliveryPartner: req.userId },
        { returnDocument: 'after' }
    );
    if (!order) fail(409, 'Another rider has taken this order');
    emitOrder(order);
    res.json(order);
});

module.exports = router;
