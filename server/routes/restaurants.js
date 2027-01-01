const router = require('express').Router();
const Restaurant = require('../models/Restaurant');
const Menu = require('../models/Menu');
const Order = require('../models/Order');
const { checkId, fail } = require('../lib/http');

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

router.get('/', async (req, res) => {
    const { type, q } = req.query;
    const filter = { isApproved: true };
    if (type === 'restaurant' || type === 'home_chef') filter.providerType = type;

    const term = typeof q === 'string' ? q.trim().slice(0, 60) : '';
    let matches = [];
    if (term) {
        const rx = new RegExp(escapeRegex(term), 'i');
        matches = await Menu.find({ dishName: rx, isAvailable: true }).select('restaurant dishName').limit(200).lean();
        filter.$or = [{ name: rx }, { cuisine: rx }, { location: rx }, { _id: { $in: matches.map((m) => m.restaurant) } }];
    }

    const restaurants = await Restaurant.find(filter).select('-owner').sort({ rating: -1, name: 1 }).limit(100).lean();
    res.json(restaurants.map((r) => ({
        ...r,
        matchedDishes: matches.filter((m) => String(m.restaurant) === String(r._id)).slice(0, 3).map((m) => m.dishName)
    })));
});

router.get('/:id', async (req, res) => {
    const restaurant = await Restaurant.findOne({ _id: checkId(req.params.id), isApproved: true })
        .populate('owner', 'name');
    if (!restaurant) fail(404, 'Kitchen not found');
    const menu = await Menu.find({ restaurant: restaurant._id }).sort({ category: 1, dishName: 1 });
    const reviews = await Order.find({ restaurant: restaurant._id, 'review.rating': { $exists: true } })
        .sort({ 'review.at': -1 }).limit(6).populate('user', 'name').select('review user');
    res.json({
        restaurant,
        menu,
        reviews: reviews.map((o) => ({
            name: o.user?.name?.split(' ')[0] || 'Guest',
            rating: o.review.rating,
            comment: o.review.comment,
            at: o.review.at
        }))
    });
});

module.exports = router;
