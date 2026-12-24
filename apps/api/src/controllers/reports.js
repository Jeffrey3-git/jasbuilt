import { prisma } from '../prisma/client.js';
import { visible } from '../prisma/visibility.js';

const REASONS = ['SPAM', 'OFFENSIVE', 'STOLEN', 'OFF_TOPIC', 'OTHER'];
const MAX_DETAILS = 500;

/**
 * @route   POST /api/reports
 * @desc    Flag one project or one comment for an admin to review
 * @access  Private
 */
export const createReport = async (req, res, next) => {
  try {
    const { projectId, commentId, reason, details } = req.body ?? {};
    const targetId = projectId || commentId;

    if (typeof targetId !== 'string' || (projectId && commentId)) {
      return res.status(400).json({ message: 'Choose one project or comment to report.' });
    }
    if (!REASONS.includes(reason)) {
      return res.status(400).json({ message: 'Choose a reason for the report.' });
    }
    if (details != null && (typeof details !== 'string' || details.length > MAX_DETAILS)) {
      return res.status(400).json({ message: `Keep the details under ${MAX_DETAILS} characters.` });
    }

    const target = projectId
      ? await prisma.project.findFirst({ where: { id: projectId, ...visible }, select: { authorId: true } })
      : await prisma.comment.findFirst({ where: { id: commentId, ...visible }, select: { userId: true } });

    if (!target) return res.status(404).json({ message: 'That content no longer exists.' });
    if ((target.authorId ?? target.userId) === req.user.id) {
      return res.status(400).json({ message: "You can't report your own content." });
    }

    await prisma.report.create({
      data: {
        reason,
        details: details?.trim() || null,
        reporterId: req.user.id,
        ...(projectId ? { projectId } : { commentId })
      }
    });

    res.status(201).json({ message: 'Report received.' });
  } catch (error) {
    if (error.code === 'P2002') {
      return res.status(409).json({ message: "You've already reported this." });
    }
    next(error);
  }
};
