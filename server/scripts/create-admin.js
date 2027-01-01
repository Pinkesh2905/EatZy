// Create an admin, or reset an existing account to admin:
//   ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='a long one' node scripts/create-admin.js
// Also lists every admin account, so you can spot any you did not create.
const mongoose = require('mongoose');
const User = require('../models/User');
const { loadEnv } = require('../config/env');

async function run() {
    loadEnv();
    await mongoose.connect(process.env.MONGO_URI);
    const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
    const password = process.env.ADMIN_PASSWORD || '';
    if (email && password) {
        if (password.length < 12) throw new Error('ADMIN_PASSWORD must be at least 12 characters');
        const user = (await User.findOne({ email })) || new User({ email, name: 'Admin' });
        user.set({ role: 'admin', password });
        await user.save();
        console.log(`${email} is now an admin.`);
    }
    const admins = await User.find({ role: 'admin' }).select('email createdAt');
    console.log('Admin accounts:', admins.map((a) => `${a.email} (since ${a.createdAt?.toISOString().slice(0, 10)})`).join(', ') || 'none');
    await mongoose.disconnect();
}

run().catch((error) => {
    console.error(error.message);
    process.exit(1);
});
