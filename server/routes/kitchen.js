// Everything a restaurant owner or home chef does with their own kitchen.
const router = require('express').Router();
const { z } = require('zod');
const Restaurant = require('../models/Restaurant');
const Menu = require('../models/Menu');
const Order = require('../models/Order');
const { protect, authorize } = require('../middleware/auth');
const { parse, fail, checkId, text, optionalText, imageUrl } = require('../lib/http');

router.use(protect, authorize('restaurant_owner', 'home_chef'));

const kitchenFields = {
    name: text(80),
    description: optionalText(300),
    location: text(80),
    cuisine: z.array(text(30)).max(6),
    image: imageUrl,
    deliveryMinutes: z.number().int().min(10).max(120),
    isOpen: z.boolean()
};
const nutrient = z.number().min(0).max(5000).default(0);
const dishFields = z.object({
    dishName: text(80),
    price: z.number().int('Use whole rupees').min(1).max(20000),
    description: optionalText(300),
    image: imageUrl,
    category: text(30).default('Mains'),
    isVeg: z.boolean(),
    isAvailable: z.boolean().default(true),
    nutritionInfo: z.object({ calories: nutrient, protein: nutrient, fats: nutrient, carbs: nutrient }).optional()
});

const mine = async (req) => (await Restaurant.findOne({ owner: req.userId })) || fail(404, 'Set up your kitchen first');

router.get('/', async (req, res) => {
    const kitchen = await Restaurant.findOne({ owner: req.userId });
    if (!kitchen) return res.json({ kitchen: null, menu: [] });
    const menu = await Menu.find({ restaurant: kitchen._id }).sort({ category: 1, dishName: 1 });
    res.json({ kitchen, menu });
});

router.post('/', async (req, res) => {
    const data = parse(z.object({
        ...kitchenFields,
        cuisine: kitchenFields.cuisine.default([]),
        deliveryMinutes: kitchenFields.deliveryMinutes.default(35),
        isOpen: kitchenFields.isOpen.default(true)
    }), req.body);
    if (await Restaurant.exists({ owner: req.userId })) fail(409, 'You already have a kitchen');
    const providerType = req.user.role === 'home_chef' ? 'home_chef' : 'restaurant';
    res.status(201).json(await Restaurant.create({ ...data, owner: req.userId, providerType, isApproved: false }));
});

router.put('/', async (req, res) => {
    const kitchen = await mine(req);
    kitchen.set(parse(z.object(kitchenFields).partial(), req.body));
    res.json(await kitchen.save());
});

router.post('/menu', async (req, res) => {
    const kitchen = await mine(req);
    res.status(201).json(await Menu.create({ ...parse(dishFields, req.body), restaurant: kitchen._id }));
});

router.put('/menu/:id', async (req, res) => {
    const kitchen = await mine(req);
    const dish = await Menu.findOne({ _id: checkId(req.params.id), restaurant: kitchen._id });
    if (!dish) fail(404, 'Dish not found');
    // partial() keeps schema defaults, so only apply the keys that were actually sent.
    const parsed = parse(dishFields.partial(), req.body);
    dish.set(Object.fromEntries(Object.entries(parsed).filter(([key]) => key in req.body)));
    res.json(await dish.save());
});

router.delete('/menu/:id', async (req, res) => {
    const kitchen = await mine(req);
    const removed = await Menu.findOneAndDelete({ _id: checkId(req.params.id), restaurant: kitchen._id });
    if (!removed) fail(404, 'Dish not found');
    res.status(204).end();
});

router.get('/orders', async (req, res) => {
    const kitchen = await mine(req);
    const live = await Order.find({ restaurant: kitchen._id, status: { $in: ['pending', 'preparing', 'picked_up', 'on_the_way'] } })
        .sort({ createdAt: 1 }).populate('user', 'name').populate('deliveryPartner', 'name');
    const recent = await Order.find({ restaurant: kitchen._id, status: { $in: ['delivered', 'cancelled'] } })
        .sort({ updatedAt: -1 }).limit(10).populate('user', 'name');
    res.json({ live, recent });
});

router.get('/stats', async (req, res) => {
    const kitchen = await mine(req);
    const match = { restaurant: kitchen._id, status: 'delivered' };
    const [totals] = await Order.aggregate([
        { $match: match },
        // Food value: what the kitchen sold, before points or delivery fees.
        { $group: { _id: null, revenue: { $sum: { $ifNull: ['$subtotal', '$totalPrice'] } }, orders: { $sum: 1 } } }
    ]);
    const topDishes = await Order.aggregate([
        { $match: match },
        { $unwind: '$items' },
        { $group: { _id: '$items.dishName', quantity: { $sum: '$items.quantity' } } },
        { $sort: { quantity: -1, _id: 1 } },
        { $limit: 5 }
    ]);
    res.json({
        revenue: totals?.revenue || 0,
        orders: totals?.orders || 0,
        average: totals ? Math.round(totals.revenue / totals.orders) : 0,
        topDishes: topDishes.map((d) => ({ dish: d._id, quantity: d.quantity }))
    });
});

module.exports = router;
