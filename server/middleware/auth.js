const jwt = require('jsonwebtoken');
const User = require('../models/User');

const signToken = (user) => jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '7d' });

// Returns the signed-in user document, or null for a missing/invalid token.
async function userFromToken(token) {
    if (!token) return null;
    let decoded;
    try {
        decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    } catch {
        return null;
    }
    return User.findById(decoded.id).select('-password');
}

const protect = async (req, res, next) => {
    const header = req.headers.authorization || '';
    const user = await userFromToken(header.startsWith('Bearer ') ? header.slice(7) : null);
    if (!user) return res.status(401).json({ message: 'Please sign in again' });
    req.user = user;
    req.userId = user._id.toString();
    next();
};

const authorize = (...roles) => (req, res, next) => {
    if (!roles.includes(req.user?.role)) {
        return res.status(403).json({ message: 'Your account cannot do that' });
    }
    next();
};

module.exports = { signToken, userFromToken, protect, authorize };
