import express from 'express';
import { getUserProfile, removeAvatar, updateAvatar } from '../controllers/users.js';
import { getMyDetails, getPeople, updateMyDetails } from '../controllers/people.js';
import { optionalAuth, protect } from '../middleware/auth.js';
import { readAvatar } from '../middleware/upload.js';

const router = express.Router();

router.get('/', protect, getPeople);
router.get('/me/details', protect, getMyDetails);
router.put('/me/details', protect, updateMyDetails);
router.get('/profile/:username', optionalAuth, getUserProfile);
router.put('/me/avatar', protect, readAvatar, updateAvatar);
router.delete('/me/avatar', protect, removeAvatar);

export default router;