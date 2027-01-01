const router = require('express').Router();
const { z } = require('zod');
const { rateLimit } = require('express-rate-limit');
const User = require('../models/User');
const { protect, signToken } = require('../middleware/auth');
const { parse, fail, text, optionalText } = require('../lib/http');

// 'admin' is never self-assigned. Use scripts/create-admin.js.
const SIGNUP_ROLES = ['customer', 'restaurant_owner', 'home_chef', 'delivery_partner'];

const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 40,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { message: 'Too many attempts. Please wait a few minutes.' }
});

const email = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email'));
const session = (user) => ({ ...user.toProfile(), token: signToken(user) });

router.post('/register', limiter, async (req, res) => {
    const data = parse(z.object({
        name: text(60),
        email,
        password: z.string().min(8, 'Use at least 8 characters').max(72),
        role: z.enum(SIGNUP_ROLES).default('customer'),
        phone: optionalText(20),
        address: optionalText(300)
    }), req.body);
    if (await User.exists({ email: data.email })) fail(409, 'An account with this email already exists');
    res.status(201).json(session(await User.create(data)));
});

router.post('/login', limiter, async (req, res) => {
    const data = parse(z.object({ email, password: z.string().min(1, 'Required') }), req.body);
    const user = await User.findOne({ email: data.email });
    if (!user || !(await user.comparePassword(data.password))) fail(401, 'Wrong email or password');
    res.json(session(user));
});

router.get('/profile', protect, (req, res) => res.json(req.user.toProfile()));

router.put('/profile', protect, async (req, res) => {
    const data = parse(z.object({
        name: text(60).optional(),
        phone: optionalText(20),
        address: optionalText(300),
        healthGoals: z.array(z.enum(User.HEALTH_GOALS)).max(6).optional()
    }), req.body);
    req.user.set(data);
    await req.user.save();
    res.json(req.user.toProfile());
});

router.put('/password', protect, limiter, async (req, res) => {
    const data = parse(z.object({
        current: z.string().min(1, 'Required'),
        next: z.string().min(8, 'Use at least 8 characters').max(72)
    }), req.body);
    const user = await User.findById(req.userId);
    // 400, not 401: a typo here must not sign the person out.
    if (!(await user.comparePassword(data.current))) fail(400, 'Your current password is wrong');
    user.password = data.next;
    await user.save();
    res.status(204).end();
});

module.exports = router;
