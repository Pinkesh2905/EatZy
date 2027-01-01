const dotenv = require('dotenv');
dotenv.config({ quiet: true }); // must run before anything reads process.env

const required = ['MONGO_URI', 'JWT_SECRET'];

function loadEnv() {
    const missing = required.filter((key) => !process.env[key]);
    if (missing.length) {
        throw new Error(`Missing ${missing.join(' and ')}. Set it in server/.env or on your host (see server/.env.example).`);
    }
}

// Comma-separated list of sites allowed to call the API. Empty means any site
// (safe here because auth uses a bearer token, never cookies).
function allowedOrigins() {
    const list = (process.env.CLIENT_ORIGINS || '').split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean);
    return list.length ? list : '*';
}

module.exports = { loadEnv, allowedOrigins };
