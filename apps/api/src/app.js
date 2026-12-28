import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import helmet from 'helmet';

import authRouter from './routes/auth.js';
import projectRoutes from './routes/projects.js';
import { createOpportunity, getOpportunities } from './controllers/opportunities.js';
import discussionRoutes from './routes/discussions.js';
import { getNews, suggestNews } from './controllers/news.js';
import userRoutes from './routes/users.js';
import leaderboardRoutes from './routes/leaderboard.js';
import adminRoutes from './routes/admin.js';
import { protect } from './middleware/auth.js';
import { firstDayLimit } from './middleware/newAccount.js';
import { readLimiter, writeLimiter } from './middleware/rateLimit.js';
import {
  answerJoinRequest, answerTeamRequest, getJoinRequests, withdrawJoinRequest, withdrawTeamRequest
} from './controllers/joinRequests.js';
import { askToTeamUp, closeTeamPost, getTeam, saveTeamPost } from './controllers/teams.js';
import { getNotifications, getUnreadCount, markNotificationsRead } from './controllers/notifications.js';
import { setCommentHelpful } from './controllers/comments.js';
import { createReport } from './controllers/reports.js';

dotenv.config();

const app = express();

// 1. Helmet configured safely to prevent blocking local assets/CDNs
app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" },
  contentSecurityPolicy: false,
}));

// Middleware Setup
// Strip any control character anywhere in the value, not just leading/trailing --
// platform env-var UIs can embed these on paste, and Node throws when a header
// value contains one. Logged as JSON so hidden characters are visible in deploy logs.
const corsOrigin = (process.env.CLIENT_URL || 'http://localhost:5173').replace(/[\x00-\x1F\x7F]+/g, '').trim();
console.log('CORS origin resolved to:', JSON.stringify(corsOrigin));

app.use(cors({
  origin: corsOrigin,
  credentials: true
}));

// 2. Body parser with strict sizing limits to prevent payload bombs
app.use(express.json({ limit: '10kb' }));

app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'healthy',
    timestamp: new Date()
  });
});

// 3. Rate limits, per visitor
app.use('/api/', readLimiter, writeLimiter);

// Route Mount Blocks
app.use('/api/auth', authRouter);
app.use('/api/projects', projectRoutes);
app.use('/api/discussions', discussionRoutes);
app.get('/api/news', getNews);
app.post('/api/news', protect, suggestNews);
app.get('/api/opportunities', getOpportunities);
app.post('/api/opportunities', protect, firstDayLimit('opportunities'), createOpportunity);
app.get('/api/opportunities/:id/team', protect, getTeam);
app.put('/api/opportunities/:id/team', protect, saveTeamPost);
app.delete('/api/opportunities/:id/team', protect, closeTeamPost);
app.post('/api/team-posts/:id/requests', protect, askToTeamUp);
app.patch('/api/team-requests/:id', protect, answerTeamRequest);
app.delete('/api/team-requests/:id', protect, withdrawTeamRequest);
app.use('/api/users', userRoutes);
app.use('/api/leaderboard', leaderboardRoutes);
app.post('/api/reports', protect, createReport);
app.get('/api/requests', protect, getJoinRequests);
app.patch('/api/requests/:id', protect, answerJoinRequest);
app.delete('/api/requests/:id', protect, withdrawJoinRequest);
app.patch('/api/comments/:id/helpful', protect, setCommentHelpful);
app.get('/api/notifications', protect, getNotifications);
app.get('/api/notifications/unread', protect, getUnreadCount);
app.post('/api/notifications/read', protect, markNotificationsRead);
app.use('/api/admin', adminRoutes);

// Error handler. Only messages meant for visitors go out (`expose` is set on bad
// requests); anything else could describe the database or server, so it stays in the logs.
app.use((err, req, res, next) => {
  console.error(`[Error] ${err.message}`);

  const status = err.expose ? err.status : 500;
  res.status(status).json({
    message: status < 500 ? 'That request could not be read.' : 'Something went wrong on our side. Please try again.'
  });
});

export default app;
