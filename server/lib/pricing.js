const Restaurant = require('../models/Restaurant');
const Menu = require('../models/Menu');
const Subscription = require('../models/Subscription');
const { MEAL_CREDIT_CAP } = require('./plans');
const { fail } = require('./http');

const DELIVERY_FEE = Number(process.env.DELIVERY_FEE ?? 39);
const FREE_DELIVERY_FROM = Number(process.env.FREE_DELIVERY_FROM ?? 499);
const POINTS_MAX_SHARE = 0.2; // points can pay for at most 20% of the food
const EARN_RATE = 0.1;

const activeSubscription = (userId) =>
    Subscription.findOne({ user: userId, status: 'active', endDate: { $gt: new Date() } }).sort({ createdAt: -1 });

// The single source of truth for what an order costs. Prices always come from the database.
async function quote(user, { restaurantId, lines, usePoints, useMealCredit }) {
    const restaurant = await Restaurant.findOne({ _id: restaurantId, isApproved: true });
    if (!restaurant) fail(404, 'This kitchen is not available');
    if (restaurant.isOpen === false) fail(409, `${restaurant.name} is closed right now`);

    const wanted = new Map();
    for (const line of lines) wanted.set(line.menuItem, (wanted.get(line.menuItem) || 0) + line.quantity);

    const dishes = await Menu.find({ _id: { $in: [...wanted.keys()] }, restaurant: restaurant._id });
    if (dishes.length !== wanted.size) fail(409, 'Some dishes are no longer on the menu. Please review your cart.');
    const soldOut = dishes.find((d) => d.isAvailable === false);
    if (soldOut) fail(409, `${soldOut.dishName} is sold out. Remove it to continue.`);

    const items = dishes.map((d) => ({
        menuItem: d._id,
        dishName: d.dishName,
        price: d.price,
        quantity: wanted.get(String(d._id)),
        nutrition: d.nutritionInfo
    }));
    const subtotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0);

    const subscription = await activeSubscription(user._id);
    const deliveryFee = subscription || subtotal >= FREE_DELIVERY_FROM ? 0 : DELIVERY_FEE;
    const mealCredit = useMealCredit && subscription?.remainingMeals > 0
        ? Math.min(MEAL_CREDIT_CAP, Math.max(...items.map((i) => i.price)))
        : 0;
    const pointsUsed = usePoints
        ? Math.max(0, Math.min(user.rewardPoints || 0, Math.floor((subtotal - mealCredit) * POINTS_MAX_SHARE)))
        : 0;
    const totalPrice = subtotal + deliveryFee - mealCredit - pointsUsed;

    return {
        restaurant, subscription, items, subtotal, deliveryFee, mealCredit, pointsUsed, totalPrice,
        pointsToEarn: Math.floor(totalPrice * EARN_RATE),
        freeDeliveryFrom: FREE_DELIVERY_FROM
    };
}

module.exports = { quote, activeSubscription, EARN_RATE };
