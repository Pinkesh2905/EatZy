const mongoose = require('mongoose');

const STATUSES = ['pending', 'preparing', 'picked_up', 'on_the_way', 'delivered', 'cancelled'];

const orderSchema = new mongoose.Schema({
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    restaurant: { type: mongoose.Schema.Types.ObjectId, ref: 'Restaurant', required: true, index: true },
    items: [{
        menuItem: { type: mongoose.Schema.Types.ObjectId, ref: 'Menu' },
        dishName: String,
        price: Number,
        quantity: Number,
        nutrition: { calories: Number, protein: Number, fats: Number, carbs: Number }
    }],
    subtotal: Number,
    deliveryFee: { type: Number, default: 0 },
    mealCredit: { type: Number, default: 0 },
    pointsUsed: { type: Number, default: 0 },
    totalPrice: { type: Number, required: true },
    status: { type: String, enum: STATUSES, default: 'pending', index: true },
    statusHistory: [{ _id: false, status: String, at: Date }],
    paymentMethod: { type: String, default: 'cod' },
    paymentStatus: { type: String, enum: ['pending', 'completed', 'failed'], default: 'pending' },
    deliveryAddress: { type: String, required: true },
    deliveryPartner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    review: { rating: Number, comment: String, at: Date }
}, { timestamps: true });

module.exports = mongoose.model('Order', orderSchema);
module.exports.STATUSES = STATUSES;
