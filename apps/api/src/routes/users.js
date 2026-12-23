import express from 'express';
import { getUserProfile } from '../controllers/users.js';
import { optionalAuth } from '../middleware/auth.js';

const router = express.Router();

router.get('/profile/:username', optionalAuth, getUserProfile);

export default router;