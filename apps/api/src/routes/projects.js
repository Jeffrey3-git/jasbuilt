import express from 'express';
import { 
  createProject, 
  getAllProjects, 
  getProjectById, 
  toggleUpvote,
  updateProject,
  deleteProject,
  getLeaderboard // 🆕 Imported the leaderboard controller helper
} from '../controllers/projects.js';
import { createComment } from '../controllers/comments.js'; // 🆕 Import the new comment helper
import { createJoinRequest } from '../controllers/joinRequests.js';
import { protect, optionalAuth } from '../middleware/auth.js';
import { firstDayLimit } from '../middleware/newAccount.js';
import { readNewScreenshot, readScreenshot } from '../middleware/upload.js';

const router = express.Router();

// Public Discover Streams
router.get('/', optionalAuth, getAllProjects);

// 🚨 RESOLVED COLLISION: Placed firmly above /:id so Express resolves the explicit path first
router.get('/leaderboard', getLeaderboard);  

router.get('/:id', optionalAuth, getProjectById); 

// Protected Action Channels
router.post('/', protect, readScreenshot, firstDayLimit('projects'), createProject);
router.patch('/:id', protect, readNewScreenshot, updateProject);
router.delete('/:id', protect, deleteProject);
router.post('/:id/upvote', protect, toggleUpvote); 
router.post('/:id/requests', protect, createJoinRequest);
router.post('/:id/comments', protect, firstDayLimit('comments and replies'), createComment); // 🆕 New comment submission route channel

export default router;
