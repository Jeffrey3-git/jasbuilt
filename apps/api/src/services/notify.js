import { prisma } from '../prisma/client.js';

/**
 * Tells someone about something another person did. `source` is one of
 * { commentId }, { replyId }, { joinRequestId } or { teamRequestId }; deleting it removes the
 * notification too. A failure is only logged, so it never undoes the action itself.
 */
export const notify = async (type, { to, from, ...source }) => {
  if (to === from) return;
  try {
    await prisma.notification.create({ data: { type, userId: to, actorId: from, ...source } });
  } catch (error) {
    console.error('Could not create a notification:', error.message);
  }
};
