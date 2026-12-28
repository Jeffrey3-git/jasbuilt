import { prisma } from '../prisma/client.js';

const LIST_SIZE = 50;
const hidden = { hiddenAt: { not: null } };

/** Mine, leaving out anything an admin has hidden and anyone suspended. */
const mine = (userId) => ({
  userId,
  actor: { suspendedAt: null },
  NOT: [
    { comment: { is: { OR: [hidden, { project: hidden }] } } },
    { reply: { is: { OR: [hidden, { thread: hidden }] } } },
    { joinRequest: { is: hidden } },
    { teamRequest: { is: hidden } }
  ]
});

const titled = { select: { id: true, title: true } };

/**
 * @route   GET /api/notifications
 * @desc    My latest notifications
 * @access  Private
 */
export const getNotifications = async (req, res, next) => {
  try {
    const notifications = await prisma.notification.findMany({
      where: mine(req.user.id),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: LIST_SIZE,
      select: {
        id: true,
        type: true,
        readAt: true,
        createdAt: true,
        actor: { select: { username: true, name: true, avatarUrl: true } },
        comment: { select: { project: titled } },
        reply: { select: { thread: titled, parent: { select: { userId: true } } } },
        joinRequest: { select: { role: true, project: titled } },
        teamRequest: { select: { teamPost: { select: { opportunity: titled } } } }
      }
    });

    res.status(200).json(
      notifications.map(({ comment, reply, joinRequest, teamRequest, readAt, ...rest }) => ({
        ...rest,
        isNew: !readAt,
        role: joinRequest?.role,
        project: comment?.project ?? joinRequest?.project,
        thread: reply?.thread,
        hackathon: teamRequest?.teamPost.opportunity,
        toMyReply: reply?.parent?.userId === req.user.id
      }))
    );
  } catch (error) {
    next(error);
  }
};

/**
 * @route   GET /api/notifications/unread
 * @desc    How many I haven't seen, for the bell
 * @access  Private
 */
export const getUnreadCount = async (req, res, next) => {
  try {
    const unread = await prisma.notification.count({ where: { ...mine(req.user.id), readAt: null } });
    res.status(200).json({ unread });
  } catch (error) {
    next(error);
  }
};

/**
 * @route   POST /api/notifications/read
 * @desc    Mark mine as read, up to the newest one that was shown
 * @access  Private
 */
export const markNotificationsRead = async (req, res, next) => {
  try {
    const upTo = new Date(typeof req.body?.upTo === 'string' ? req.body.upTo : NaN);
    if (Number.isNaN(upTo.getTime())) return res.status(400).json({ message: 'That date could not be read.' });

    await prisma.notification.updateMany({
      where: { userId: req.user.id, readAt: null, createdAt: { lte: upTo } },
      data: { readAt: new Date() }
    });
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};
