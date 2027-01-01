// End-to-end API tests. Needs a throwaway MongoDB:
//   TEST_MONGO_URI=mongodb://127.0.0.1:27017/eatzy_test npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const mongoose = require('mongoose');
const { io: connect } = require('socket.io-client');

process.env.JWT_SECRET = 'test-secret';
const createApp = require('../createApp');
const { init } = require('../socket');
const User = require('../models/User');
const Restaurant = require('../models/Restaurant');
const Menu = require('../models/Menu');

const uri = process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/eatzy_test';
let server, base, ioServer, kitchen, dish, sideDish;
const tokens = {};

async function call(method, path, { as, body } = {}) {
    const res = await fetch(base + path, {
        method,
        headers: { 'content-type': 'application/json', ...(as && { authorization: `Bearer ${tokens[as]}` }) },
        body: body && JSON.stringify(body)
    });
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
}

async function signup(key, role) {
    const res = await call('POST', '/auth/register', { body: { name: key, email: `${key}@test.dev`, password: 'password123', role } });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    tokens[key] = res.body.token;
    return res.body;
}

const order = (extra = {}) => ({ restaurant: String(kitchen._id), items: [{ menuItem: String(dish._id), quantity: 2 }], deliveryAddress: '12 Test Street', ...extra });
const points = async (key) => (await User.findOne({ email: `${key}@test.dev` })).rewardPoints;

test.before(async () => {
    await mongoose.connect(uri);
    await mongoose.connection.db.dropDatabase();
    await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
    server = http.createServer(createApp());
    ioServer = init(server);
    await new Promise((resolve) => server.listen(0, resolve));
    base = `http://127.0.0.1:${server.address().port}/api`;

    const owner = await signup('owner', 'restaurant_owner');
    await signup('other', 'restaurant_owner');
    await signup('cust', 'customer');
    await signup('cust2', 'customer');
    await signup('rider', 'delivery_partner');
    await signup('rider2', 'delivery_partner');
    kitchen = await Restaurant.create({ owner: owner._id, name: 'Test Kitchen', location: 'Here', isApproved: true });
    dish = await Menu.create({ restaurant: kitchen._id, dishName: 'Dal', price: 200, isVeg: true, nutritionInfo: { calories: 300, protein: 25 } });
    sideDish = await Menu.create({ restaurant: kitchen._id, dishName: 'Roti', price: 30 });
});

test.after(async () => {
    ioServer.close();
    server.closeAllConnections();
    await mongoose.disconnect();
});

test('nobody can sign up as admin, and weak passwords are refused', async () => {
    const admin = await call('POST', '/auth/register', { body: { name: 'x', email: 'x@test.dev', password: 'password123', role: 'admin' } });
    assert.equal(admin.status, 400);
    const weak = await call('POST', '/auth/register', { body: { name: 'y', email: 'y@test.dev', password: '123' } });
    assert.equal(weak.status, 400);
});

test('the server sets the price, whatever the browser sends', async () => {
    const res = await call('POST', '/orders', { as: 'cust', body: order({ totalPrice: 1, items: [{ menuItem: String(dish._id), quantity: 2, price: 0 }] }) });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.equal(res.body.subtotal, 400);
    assert.equal(res.body.deliveryFee, 39);
    assert.equal(res.body.totalPrice, 439);
});

test('points are capped at 20% and returned when the order is cancelled', async () => {
    const before = await points('cust');
    const res = await call('POST', '/orders', { as: 'cust', body: order({ usePoints: true, items: [{ menuItem: String(sideDish._id), quantity: 1 }] }) });
    assert.equal(res.body.pointsUsed, 6);
    assert.equal(await points('cust'), before - 6);
    assert.equal((await call('PUT', `/orders/${res.body._id}/cancel`, { as: 'cust' })).status, 200);
    assert.equal(await points('cust'), before);
    assert.equal((await call('PUT', `/orders/${res.body._id}/cancel`, { as: 'cust' })).status, 409);
    assert.equal(await points('cust'), before);
});

test('order lifecycle: permissions, one rider, points once, one review', async () => {
    const { body: placed } = await call('POST', '/orders', { as: 'cust', body: order() });
    const path = `/orders/${placed._id}`;
    assert.equal((await call('GET', path, { as: 'cust2' })).status, 404);
    assert.equal((await call('GET', path, { as: 'other' })).status, 404);
    assert.equal((await call('PUT', `${path}/status`, { as: 'cust', body: { status: 'delivered' } })).status, 403);
    assert.equal((await call('PUT', `${path}/status`, { as: 'owner', body: { status: 'delivered' } })).status, 409);
    assert.equal((await call('PUT', `${path}/status`, { as: 'owner', body: { status: 'preparing' } })).status, 200);
    assert.equal((await call('PUT', `${path}/cancel`, { as: 'cust' })).status, 409);

    const accept = `/delivery/orders/${placed._id}/accept`;
    assert.equal((await call('POST', accept, { as: 'rider' })).status, 409, 'offline riders cannot accept');
    await call('PUT', '/delivery/status', { as: 'rider', body: { isOnline: true } });
    await call('PUT', '/delivery/status', { as: 'rider2', body: { isOnline: true } });
    const queue = await call('GET', '/delivery/dashboard', { as: 'rider' });
    assert.ok(queue.body.available.length);
    assert.equal(queue.body.available[0].deliveryAddress, undefined, 'no address before accepting');
    const claims = await Promise.all([call('POST', accept, { as: 'rider' }), call('POST', accept, { as: 'rider2' })]);
    assert.deepEqual(claims.map((c) => c.status).sort(), [200, 409]);
    const winner = claims[0].status === 200 ? 'rider' : 'rider2';

    const before = await points('cust');
    for (const status of ['picked_up', 'on_the_way', 'delivered']) {
        const moved = await call('PUT', `${path}/status`, { as: winner, body: { status } });
        assert.equal(moved.status, 200, JSON.stringify(moved.body));
    }
    assert.equal(await points('cust'), before + 43);
    assert.equal((await call('PUT', `${path}/status`, { as: winner, body: { status: 'delivered' } })).status, 409);
    assert.equal(await points('cust'), before + 43);

    assert.equal((await call('POST', `${path}/review`, { as: 'cust', body: { rating: 4, comment: 'Good' } })).status, 201);
    assert.equal((await call('POST', `${path}/review`, { as: 'cust', body: { rating: 1 } })).status, 409);
    const page = await call('GET', `/restaurants/${kitchen._id}`);
    assert.equal(page.body.restaurant.rating, 4);
    assert.equal(page.body.reviews.length, 1);

    const stats = await call('GET', '/kitchen/stats', { as: 'owner' });
    assert.equal(stats.body.revenue, 400);
    const summary = await call('GET', '/recommendations/summary', { as: 'cust' });
    assert.equal(summary.body.totals.calories, 600);
});

test('a plan gives nothing until an admin confirms payment', async () => {
    const plan = await call('POST', '/subscriptions', { as: 'cust2', body: { planId: 'weekly', price: 0 } });
    assert.equal(plan.body.price, 1499);
    assert.equal(plan.body.status, 'pending');
    const unpaid = await call('POST', '/orders/quote', { as: 'cust2', body: { ...order(), useMealCredit: true } });
    assert.equal(unpaid.body.mealCredit, 0);
    assert.equal(unpaid.body.deliveryFee, 39);

    assert.equal((await call('PUT', `/admin/subscriptions/${plan.body._id}/activate`, { as: 'cust2' })).status, 403);
    await signup('boss', 'customer');
    await User.updateOne({ email: 'boss@test.dev' }, { role: 'admin' });
    assert.equal((await call('GET', '/admin/overview', { as: 'boss' })).body.planRequests.length, 1);
    assert.equal((await call('PUT', `/admin/subscriptions/${plan.body._id}/activate`, { as: 'boss' })).status, 200);

    const res = await call('POST', '/orders', { as: 'cust2', body: order({ useMealCredit: true }) });
    assert.equal(res.body.deliveryFee, 0);
    assert.equal(res.body.mealCredit, 200);
    assert.equal(res.body.totalPrice, 200);
    assert.equal((await call('GET', '/subscriptions/my', { as: 'cust2' })).body.remainingMeals, 6);
});

test('changing password needs the current one', async () => {
    assert.equal((await call('PUT', '/auth/password', { as: 'cust', body: { current: 'nope', next: 'brandnew123' } })).status, 400);
    assert.equal((await call('PUT', '/auth/password', { as: 'cust', body: { current: 'password123', next: 'brandnew123' } })).status, 204);
    assert.equal((await call('POST', '/auth/login', { body: { email: 'cust@test.dev', password: 'brandnew123' } })).status, 200);
});

test('owners cannot approve themselves or touch another kitchen', async () => {
    const made = await call('POST', '/kitchen', { as: 'other', body: { name: 'Mine', location: 'There', isApproved: true } });
    assert.equal(made.body.isApproved, false);
    const updated = await call('PUT', '/kitchen', { as: 'other', body: { isApproved: true, rating: 5, name: 'Renamed' } });
    assert.equal(updated.body.isApproved, false);
    assert.equal(updated.body.rating, 0);
    assert.equal((await call('PUT', `/kitchen/menu/${dish._id}`, { as: 'other', body: { price: 1 } })).status, 404);
    const edit = await call('PUT', `/kitchen/menu/${dish._id}`, { as: 'owner', body: { isAvailable: false } });
    assert.equal(edit.body.category, 'Mains');
    assert.equal(edit.body.price, 200);
    assert.equal((await call('POST', '/orders', { as: 'cust', body: order() })).status, 409, 'sold out dishes cannot be ordered');
    await call('PUT', `/kitchen/menu/${dish._id}`, { as: 'owner', body: { isAvailable: true } });
});

test('group order: each person edits only their own plate; only the host checks out', async () => {
    const { body: group } = await call('POST', '/group-orders', { as: 'cust', body: { restaurantId: String(kitchen._id) } });
    const items = `/group-orders/${group.code}/items`;
    await call('PUT', items, { as: 'cust', body: { menuItem: String(dish._id), quantity: 1 } });
    const joined = await call('PUT', items, { as: 'cust2', body: { menuItem: String(sideDish._id), quantity: 3 } });
    assert.equal(joined.body.members.length, 2);
    assert.equal((await call('POST', `/group-orders/${group.code}/checkout`, { as: 'cust2', body: { deliveryAddress: 'A' } })).status, 409);
    const done = await call('POST', `/group-orders/${group.code}/checkout`, { as: 'cust', body: { deliveryAddress: 'A' } });
    assert.equal(done.body.subtotal, 290);
    assert.equal((await call('PUT', items, { as: 'cust', body: { menuItem: String(dish._id), quantity: 2 } })).status, 409);
});

test('live updates reach only people connected to the order', async () => {
    const { body: placed } = await call('POST', '/orders', { as: 'cust', body: order() });
    const open = (key) => new Promise((resolve, reject) => {
        const socket = connect(base.replace('/api', ''), { auth: { token: tokens[key] }, transports: ['websocket'] });
        socket.on('connect', () => resolve(socket));
        socket.on('connect_error', reject);
    });
    const mine = await open('cust');
    const stranger = await open('cust2');
    const heard = { mine: 0, stranger: 0 };
    mine.on('order_updated', () => heard.mine++);
    stranger.on('order_updated', () => heard.stranger++);
    stranger.emit('join_order', placed._id);
    await new Promise((r) => setTimeout(r, 200));
    await call('PUT', `/orders/${placed._id}/status`, { as: 'owner', body: { status: 'preparing' } });
    await new Promise((r) => setTimeout(r, 300));
    mine.close();
    stranger.close();
    assert.deepEqual(heard, { mine: 1, stranger: 0 });
    await assert.rejects(open('nobody'));
});
