// Local development talks to the local server; everything else to the hosted API.
const local = ['localhost', '127.0.0.1'].includes(window.location.hostname);

export const API_ORIGIN = local ? 'http://localhost:5000' : 'https://eatzy-production.up.railway.app';
export const API_BASE_URL = `${API_ORIGIN}/api`;
