const mongoose = require('mongoose');

const menuSchema = new mongoose.Schema({
    restaurant: { type: mongoose.Schema.Types.ObjectId, ref: 'Restaurant', required: true, index: true },
    dishName: { type: String, required: true },
    price: { type: Number, required: true, min: 0 },
    description: { type: String },
    image: { type: String },
    category: { type: String, default: 'Mains' },
    isVeg: { type: Boolean }, // left unset when unknown, so nothing is wrongly marked veg
    nutritionInfo: {
        calories: { type: Number, default: 0 },
        protein: { type: Number, default: 0 },
        fats: { type: Number, default: 0 },
        carbs: { type: Number, default: 0 }
    },
    isAvailable: { type: Boolean, default: true }
}, { timestamps: true });

module.exports = mongoose.model('Menu', menuSchema);
