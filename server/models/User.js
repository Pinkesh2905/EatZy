const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const ROLES = ['customer', 'restaurant_owner', 'home_chef', 'delivery_partner', 'admin'];
const HEALTH_GOALS = ['high_protein', 'low_carb', 'low_fat', 'vegan', 'keto', 'weight_loss'];

const userSchema = new mongoose.Schema({
    name: { type: String, required: true },
    username: { type: String, unique: true, sparse: true },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    phone: { type: String },
    role: { type: String, enum: ROLES, default: 'customer' },
    address: { type: String },
    isOnline: { type: Boolean, default: false }, // delivery partners
    currentLocation: { lat: Number, lng: Number },
    healthGoals: { type: [String], enum: HEALTH_GOALS, default: [] },
    rewardPoints: { type: Number, default: 100 } // welcome points
}, { timestamps: true });

userSchema.pre('save', async function () {
    if (!this.isModified('password')) return;
    this.password = await bcrypt.hash(this.password, 10);
});

userSchema.methods.comparePassword = function (entered) {
    return bcrypt.compare(entered, this.password);
};

userSchema.methods.toProfile = function () {
    const { _id, name, email, role, phone, address, rewardPoints, healthGoals, isOnline } = this;
    return { _id, name, email, role, phone, address, rewardPoints, healthGoals, isOnline };
};

module.exports = mongoose.model('User', userSchema);
module.exports.ROLES = ROLES;
module.exports.HEALTH_GOALS = HEALTH_GOALS;
