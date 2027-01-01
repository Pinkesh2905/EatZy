const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const mongoose = require('mongoose');
const { allowedOrigins } = require('./config/env');
const { errorHandler } = require('./lib/http');

function createApp() {
    const app = express();
    app.set('trust proxy', 1); // behind the host's proxy, so rate limits see real IPs
    app.use(helmet());
    app.use(cors({ origin: allowedOrigins() }));
    app.use(express.json({ limit: '50kb' }));

    app.get('/', (req, res) => res.send('EatZy API is running...'));
    app.get('/api/health', (req, res) => {
        const db = mongoose.connection.readyState === 1;
        res.status(db ? 200 : 503).json({ ok: db });
    });

    app.use('/api/auth', require('./routes/auth'));
    app.use('/api/restaurants', require('./routes/restaurants'));
    app.use('/api/orders', require('./routes/orders'));
    app.use('/api/kitchen', require('./routes/kitchen'));
    app.use('/api/delivery', require('./routes/delivery'));
    app.use('/api/admin', require('./routes/admin'));
    app.use('/api/recommendations', require('./routes/recommendations'));
    app.use('/api/subscriptions', require('./routes/subscriptions'));
    app.use('/api/group-orders', require('./routes/groupOrders'));

    app.use('/api', (req, res) => res.status(404).json({ message: 'Not found' }));
    app.use(errorHandler);
    return app;
}

module.exports = createApp;
