import { prisma } from '../prisma/client.js';
import { visible } from '../prisma/visibility.js';

const REASONS = ['SPAM', 'OFFENSIVE', 'STOLEN', 'OFF_TOPIC', 'OTHER'];
const MAX_DETAILS = 500;

// What can be reported: the body field naming it, its model, and who owns it.
const TARGETS = {
  projectId: { model: 'project', owner: 'authorId' },
  commentId: { model: 'comment', owner: 'userId' },
  threadId: { model: 'thread', owner: 'authorId' },
  replyId: { model: 'reply', owner: 'userId' }
};

/**
 * @route   POST /api/reports
 * @desc    Flag one project, comment, thread or reply for an admin to review
 * @access  Private
 */
export const createReport = async (req, res, next) => {
  try {
    const { reason, details, ...body } = req.body ?? {};
    const keys = Object.keys(TARGETS).filter((key) => body[key]);
    const [key] = keys;

    if (keys.length !== 1 || typeof body[key] !== 'string') {
      return res.status(400).json({ message: 'Choose one thing to report.' });
    }
    if (!REASONS.includes(reason)) {
      return res.status(400).json({ message: 'Choose a reason for the report.' });
    }
    if (details != null && (typeof details !== 'string' || details.length > MAX_DETAILS)) {
      return res.status(400).json({ message: `Keep the details under ${MAX_DETAILS} characters.` });
    }

    const { model, owner } = TARGETS[key];
    const target = await prisma[model].findFirst({
      where: { id: body[key], ...visible },
      select: { [owner]: true }
    });

    if (!target) return res.status(404).json({ message: 'That content no longer exists.' });
    if (target[owner] === req.user.id) {
      return res.status(400).json({ message: "You can't report your own content." });
    }

    await prisma.report.create({
      data: {
        reason,
        details: details?.trim() || null,
        reporterId: req.user.id,
        [key]: body[key]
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
