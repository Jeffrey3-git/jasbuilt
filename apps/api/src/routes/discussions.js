import { Router } from 'express';
import {
  createReply,
  createThread,
  getThread,
  getThreads,
  toggleThreadUpvote
} from '../controllers/discussions.js';
import { optionalAuth, protect } from '../middleware/auth.js';
import { firstDayLimit } from '../middleware/newAccount.js';

const router = Router();

router.get('/', optionalAuth, getThreads);
router.post('/', protect, firstDayLimit('discussions'), createThread);
router.get('/:id', optionalAuth, getThread);
router.post('/:id/replies', protect, firstDayLimit('comments and replies'), createReply);
router.post('/:id/upvote', protect, toggleThreadUpvote);

export default router;
