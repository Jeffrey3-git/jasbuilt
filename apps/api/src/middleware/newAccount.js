import { prisma } from '../prisma/client.js';

const HOUR = 60 * 60 * 1000;
const FIRST_DAY = 24 * HOUR;

// Enough for a student settling in, too little for spam to be worth it
const LIMITS = {
  projects: { max: 2, count: (id) => prisma.project.count({ where: { authorId: id } }) },
  discussions: { max: 3, count: (id) => prisma.thread.count({ where: { authorId: id } }) },
  opportunities: { max: 2, count: (id) => prisma.opportunity.count({ where: { submittedById: id } }) },
  'comments and replies': {
    max: 20,
    count: async (id) => {
      const where = { userId: id };
      const [comments, replies] = await Promise.all([prisma.comment.count({ where }), prisma.reply.count({ where })]);
      return comments + replies;
    }
  }
};

/** Limits how much an account can post in its first 24 hours. Use after `protect`. */
export const firstDayLimit = (what) => {
  const { max, count } = LIMITS[what];
  return async (req, res, next) => {
    try {
      const left = req.user.createdAt.getTime() + FIRST_DAY - Date.now();
      if (left <= 0 || req.user.role === 'ADMIN' || (await count(req.user.id)) < max) return next();

      const hours = Math.ceil(left / HOUR);
      res.status(429).json({
        message: `New accounts can post up to ${max} ${what} on their first day. You can post more in about ${hours} ${hours === 1 ? 'hour' : 'hours'}.`
      });
    } catch (error) {
      next(error);
    }
  };
};
