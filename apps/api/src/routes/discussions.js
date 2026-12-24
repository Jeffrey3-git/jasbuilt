import { Router } from 'express';
import {
  createReply,
  createThread,
  getThread,
  getThreads,
  toggleThreadUpvote
} from '../controllers/discussions.js';
import { optionalAuth, protect } from '../middleware/auth.js';

const router = Router();

router.get('/', optionalAuth, getThreads);
router.post('/', protect, createThread);
router.get('/:id', optionalAuth, getThread);
router.post('/:id/replies', protect, createReply);
router.post('/:id/upvote', protect, toggleThreadUpvote);

export default router;
