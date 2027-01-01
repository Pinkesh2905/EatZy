const mongoose = require('mongoose');

const restaurantSchema = new mongoose.Schema({
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true },
    description: { type: String, default: '' },
    location: { type: String, required: true },
    cuisine: [String],
    rating: { type: Number, default: 0 },
    ratingCount: { type: Number, default: 0 },
    image: { type: String },
    deliveryMinutes: { type: Number, default: 35 },
    isOpen: { type: Boolean, default: true },
    isApproved: { type: Boolean, default: false },
    providerType: { type: String, enum: ['restaurant', 'home_chef'], default: 'restaurant' }
}, { timestamps: true });

module.exports = mongoose.model('Restaurant', restaurantSchema);
