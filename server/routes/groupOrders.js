const router = require('express').Router();
const crypto = require('crypto');
const { z } = require('zod');
const GroupOrder = require('../models/GroupOrder');
const Restaurant = require('../models/Restaurant');
const Menu = require('../models/Menu');
const { protect } = require('../middleware/auth');
const { placeOrder } = require('../lib/orders');
const { emitGroup } = require('../socket');
const { parse, fail, objectId, text } = require('../lib/http');

router.use(protect);

const view = (code) => GroupOrder.findOne({ code: String(code).toUpperCase() })
    .populate('host', 'name')
    .populate('members.user', 'name')
    .populate('restaurant', 'name location');

const load = async (code) => (await view(code)) || fail(404, 'No group order with that code');

router.post('/', async (req, res) => {
    const { restaurantId } = parse(z.object({ restaurantId: objectId }), req.body);
    if (!(await Restaurant.exists({ _id: restaurantId, isApproved: true }))) fail(404, 'Kitchen not found');
    const code = crypto.randomBytes(4).toString('hex').toUpperCase();
    await GroupOrder.create({ host: req.userId, restaurant: restaurantId, code, members: [{ user: req.userId, items: [] }] });
    res.status(201).json(await view(code));
});

router.get('/:code', async (req, res) => res.json(await load(req.params.code)));

// Set how many of one dish *I* want. Quantity 0 removes it.
router.put('/:code/items', async (req, res) => {
    const { menuItem, quantity } = parse(z.object({ menuItem: objectId, quantity: z.number().int().min(0).max(20) }), req.body);
    const group = await GroupOrder.findOne({ code: req.params.code.toUpperCase() });
    if (!group) fail(404, 'No group order with that code');
    if (group.status !== 'active') fail(409, 'This group order is closed');

    let member = group.members.find((m) => m.user.toString() === req.userId);
    if (!member) {
        if (group.members.length >= 20) fail(409, 'This group is full');
        group.members.push({ user: req.userId, items: [] });
        member = group.members[group.members.length - 1];
    }
    const index = member.items.findIndex((i) => String(i.menuItem) === menuItem);
    if (quantity === 0) {
        if (index >= 0) member.items.splice(index, 1);
    } else if (index >= 0) {
        member.items[index].quantity = quantity;
    } else {
        const dish = await Menu.findOne({ _id: menuItem, restaurant: group.restaurant, isAvailable: true });
        if (!dish) fail(409, 'That dish is not available');
        member.items.push({ menuItem, dishName: dish.dishName, price: dish.price, quantity });
    }
    await group.save();
    emitGroup(group.code);
    res.json(await view(group.code));
});

router.post('/:code/checkout', async (req, res) => {
    const { deliveryAddress } = parse(z.object({ deliveryAddress: text(300) }), req.body);
    const code = req.params.code.toUpperCase();
    // Close the group first so a double click cannot order twice.
    const group = await GroupOrder.findOneAndUpdate(
        { code, host: req.userId, status: 'active' },
        { status: 'completed' },
        { returnDocument: 'after' }
    );
    if (!group) fail(409, 'Only the host can place an open group order, once');
    try {
        const lines = group.members.flatMap((m) => m.items.map((i) => ({ menuItem: String(i.menuItem), quantity: i.quantity })));
        if (!lines.length) fail(400, 'Add at least one dish first');
        const order = await placeOrder(req.user, { restaurantId: group.restaurant, lines, deliveryAddress });
        group.order = order._id;
        await group.save();
        emitGroup(code);
        res.status(201).json(order);
    } catch (error) {
        await GroupOrder.updateOne({ _id: group._id }, { status: 'active' });
        throw error;
    }
});

module.exports = router;
