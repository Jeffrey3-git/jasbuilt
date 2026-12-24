import app from './app.js';
import { scheduleNews } from './services/news.js';

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`🚀 JASBuilt API Server executing on port ${PORT}`);
  scheduleNews();
});
