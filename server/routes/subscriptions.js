const router = require('express').Router();
const { z } = require('zod');
const Subscription = require('../models/Subscription');
const { protect } = require('../middleware/auth');
const { activeSubscription } = require('../lib/pricing');
const { PLANS } = require('../lib/plans');
const { parse, fail } = require('../lib/http');

router.get('/plans', (req, res) => res.json(PLANS));

router.use(protect);

// The live plan if there is one, otherwise a request still waiting for payment.
router.get('/my', async (req, res) => res.json(
    (await activeSubscription(req.userId)) || (await Subscription.findOne({ user: req.userId, status: 'pending' }))
));

// No payment gateway is connected, so this only requests a plan. An admin activates it after payment.
router.post('/', async (req, res) => {
    const { planId } = parse(z.object({ planId: z.enum(PLANS.map((p) => p.id)) }), req.body);
    if ((await activeSubscription(req.userId)) || (await Subscription.exists({ user: req.userId, status: 'pending' }))) {
        fail(409, 'You already have a plan or a request waiting');
    }
    const plan = PLANS.find((p) => p.id === planId);
    const subscription = await Subscription.create({
        user: req.userId,
        planName: plan.planName,
        type: plan.type,
        price: plan.price,
        endDate: new Date(Date.now() + plan.days * 24 * 60 * 60 * 1000),
        mealsPerWeek: plan.meals, // total credits in the plan (field name kept for existing data)
        remainingMeals: plan.meals
    });
    res.status(201).json(subscription);
});

router.delete('/my', async (req, res) => {
    await Subscription.updateMany({ user: req.userId, status: { $in: ['active', 'pending'] } }, { status: 'cancelled' });
    res.status(204).end();
});

module.exports = router;
