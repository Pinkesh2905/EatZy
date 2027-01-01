const router = require('express').Router();
const Menu = require('../models/Menu');
const Order = require('../models/Order');
const Restaurant = require('../models/Restaurant');
const { protect } = require('../middleware/auth');

const RULES = {
    high_protein: { 'nutritionInfo.protein': { $gte: 20 } },
    low_carb: { 'nutritionInfo.carbs': { $lte: 30 } },
    keto: { 'nutritionInfo.carbs': { $lte: 15 } },
    low_fat: { 'nutritionInfo.fats': { $lte: 12 } },
    weight_loss: { 'nutritionInfo.calories': { $gt: 0, $lte: 400 } },
    vegan: { isVeg: true, description: /vegan|dairy/i }
};

router.use(protect);

// Dishes that match every goal the person picked.
router.get('/', async (req, res) => {
    const goals = (req.user.healthGoals || []).filter((g) => RULES[g]);
    if (!goals.length) return res.json([]);
    const open = await Restaurant.find({ isApproved: true, isOpen: { $ne: false } }).distinct('_id');
    const dishes = await Menu.find({ restaurant: { $in: open }, isAvailable: true, $and: goals.map((g) => RULES[g]) })
        .populate('restaurant', 'name')
        .sort({ 'nutritionInfo.protein': -1 })
        .limit(8);
    res.json(dishes);
});

// Nutrition actually eaten in the last 30 days, taken from delivered orders.
router.get('/summary', async (req, res) => {
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const orders = await Order.find({ user: req.userId, status: 'delivered', createdAt: { $gte: since } }).lean();

    // Orders placed before nutrition was stored are looked up by dish name.
    const names = orders.flatMap((o) => o.items.filter((i) => !i.nutrition?.calories).map((i) => i.dishName));
    const dishes = await Menu.find({ dishName: { $in: names } }).lean();
    const byName = new Map(dishes.map((d) => [d.dishName, d.nutritionInfo]));

    const totals = { calories: 0, protein: 0, carbs: 0, fats: 0 };
    let unknownItems = 0;
    for (const item of orders.flatMap((o) => o.items)) {
        const info = item.nutrition?.calories ? item.nutrition : byName.get(item.dishName);
        if (!info?.calories) { unknownItems += item.quantity; continue; }
        for (const key of Object.keys(totals)) totals[key] += (info[key] || 0) * item.quantity;
    }
    res.json({ orders: orders.length, totals, unknownItems });
});

module.exports = router;
