import { Router } from 'express';
import { protect, requireAdmin } from '../middleware/auth.js';
import {
  dismissReport,
  getHiddenComments,
  getProjects,
  getReports,
  getStats,
  getThreads,
  getUsers,
  setCommentHidden,
  setJoinRequestHidden,
  setTeamPostHidden,
  setTeamRequestHidden,
  setProjectHidden,
  setReplyHidden,
  setThreadHidden,
  setUserSuspended
} from '../controllers/admin.js';
import { fetchNews, getNewsForReview, postNews, updateNews } from '../controllers/news.js';
import { getOpportunitiesForReview, setOpportunityStatus } from '../controllers/opportunities.js';
import { removeUserAvatar } from '../controllers/users.js';

const router = Router();

// Every admin route is guarded here, so a new one can't be added unprotected.
router.use(protect, requireAdmin);

router.get('/stats', getStats);
router.get('/reports', getReports);
router.post('/reports/:id/dismiss', dismissReport);
router.get('/projects', getProjects);
router.patch('/projects/:id', setProjectHidden);
router.get('/comments', getHiddenComments);
router.patch('/comments/:id', setCommentHidden);
router.get('/threads', getThreads);
router.patch('/threads/:id', setThreadHidden);
router.patch('/replies/:id', setReplyHidden);
router.patch('/requests/:id', setJoinRequestHidden);
router.patch('/team-posts/:id', setTeamPostHidden);
router.patch('/team-requests/:id', setTeamRequestHidden);
router.get('/news', getNewsForReview);
router.post('/news', postNews);
router.post('/news/fetch', fetchNews);
router.patch('/news/:id', updateNews);
router.get('/opportunities', getOpportunitiesForReview);
router.patch('/opportunities/:id', setOpportunityStatus);
router.get('/users', getUsers);
router.patch('/users/:id', setUserSuspended);
router.delete('/users/:id/avatar', removeUserAvatar);

export default router;
