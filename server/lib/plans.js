// Subscription catalogue. Prices live here so the browser cannot choose its own.
const MEAL_CREDIT_CAP = 300;

const PLANS = [
    { id: 'weekly', planName: 'Weekly Vitality', type: 'weekly', days: 7, price: 1499, meals: 7,
      features: ['7 meal credits, each worth up to ₹300', 'Free delivery on every order', 'Cancel any time'] },
    { id: 'monthly', planName: 'Monthly Green', type: 'monthly', days: 30, price: 4999, meals: 30,
      features: ['30 meal credits, each worth up to ₹300', 'Free delivery on every order', 'Cancel any time'] }
];

module.exports = { PLANS, MEAL_CREDIT_CAP };
