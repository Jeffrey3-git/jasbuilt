import express from 'express';
import { getUserProfile, removeAvatar, updateAvatar } from '../controllers/users.js';
import { optionalAuth, protect } from '../middleware/auth.js';
import { readAvatar } from '../middleware/upload.js';

const router = express.Router();

router.get('/profile/:username', optionalAuth, getUserProfile);
router.put('/me/avatar', protect, readAvatar, updateAvatar);
router.delete('/me/avatar', protect, removeAvatar);

export default router;