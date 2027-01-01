const router = require('express').Router();
const Order = require('../models/Order');
const User = require('../models/User');
const Restaurant = require('../models/Restaurant');
const Subscription = require('../models/Subscription');
const { PLANS } = require('../lib/plans');
const { protect, authorize } = require('../middleware/auth');
const { checkId, fail } = require('../lib/http');

router.use(protect, authorize('admin'));

router.get('/overview', async (req, res) => {
    const since = new Date();
    since.setMonth(since.getMonth() - 5, 1);
    since.setHours(0, 0, 0, 0);

    const [orders, users, kitchens, money, monthly, pending, people, planRequests] = await Promise.all([
        Order.countDocuments(),
        User.countDocuments(),
        Restaurant.countDocuments({ isApproved: true }),
        Order.aggregate([{ $match: { status: 'delivered' } }, { $group: { _id: null, total: { $sum: '$totalPrice' } } }]),
        Order.aggregate([
            { $match: { status: 'delivered', createdAt: { $gte: since } } },
            { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt', timezone: 'Asia/Kolkata' } }, sales: { $sum: '$totalPrice' } } },
            { $sort: { _id: 1 } }
        ]),
        Restaurant.find({ isApproved: false }).sort({ createdAt: 1 }).populate('owner', 'name email'),
        User.find().sort({ createdAt: -1 }).limit(25).select('name email role createdAt'),
        Subscription.find({ status: 'pending' }).sort({ createdAt: 1 }).populate('user', 'name email phone')
    ]);
    res.json({
        stats: { orders, users, kitchens, revenue: money[0]?.total || 0 },
        monthly: monthly.map((m) => ({ month: m._id, sales: m.sales })),
        pending,
        users: people,
        planRequests
    });
});

router.put('/restaurants/:id/approve', async (req, res) => {
    const kitchen = await Restaurant.findByIdAndUpdate(checkId(req.params.id), { isApproved: true }, { returnDocument: 'after' });
    if (!kitchen) fail(404, 'Kitchen not found');
    res.json(kitchen);
});

// Rejecting removes the unapproved application; approved kitchens are never deleted here.
router.delete('/restaurants/:id', async (req, res) => {
    const removed = await Restaurant.findOneAndDelete({ _id: checkId(req.params.id), isApproved: false });
    if (!removed) fail(404, 'Application not found');
    res.status(204).end();
});

// Call after the money has been collected. The plan period starts now.
router.put('/subscriptions/:id/activate', async (req, res) => {
    const request = await Subscription.findOne({ _id: checkId(req.params.id), status: 'pending' });
    if (!request) fail(404, 'Request not found');
    const days = PLANS.find((p) => p.planName === request.planName)?.days || 7;
    request.set({ status: 'active', startDate: new Date(), endDate: new Date(Date.now() + days * 24 * 60 * 60 * 1000) });
    res.json(await request.save());
});

module.exports = router;
