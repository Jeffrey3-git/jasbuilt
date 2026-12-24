import app from './app.js';
import { scheduleNews } from './services/news.js';

// Anyone who can guess this can sign in as anyone
if ((process.env.JWT_SECRET ?? '').length < 32) {
  console.warn('[Security] JWT_SECRET is missing or too short. Set a long random one (see .env.example).');
}

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`🚀 JASBuilt API Server executing on port ${PORT}`);
  scheduleNews();
});
