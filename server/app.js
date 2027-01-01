const http = require('http');
const { loadEnv } = require('./config/env'); // first, so .env is loaded for everything below
const connectDB = require('./config/db');
const createApp = require('./createApp');
const { init } = require('./socket');

async function start() {
    loadEnv();
    await connectDB();
    const server = http.createServer(createApp());
    init(server);
    const PORT = process.env.PORT || 5000;
    server.listen(PORT, () => console.log(`Server running on port ${PORT}`));
}

start().catch((error) => {
    console.error(`Could not start: ${error.message}`);
    process.exit(1);
});
