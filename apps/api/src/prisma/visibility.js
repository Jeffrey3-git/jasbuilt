import { prisma } from './client.js';

/** Content an admin has hidden never appears in public responses or counts. */
export const visible = { hiddenAt: null };

export const publicCounts = {
  select: { upvotes: true, comments: { where: visible } }
};

export const threadCounts = {
  select: { upvotes: true, replies: { where: visible } }
};

/** Hidden projects and threads stay visible to their author (with a notice) and to admins. */
export const isHiddenFrom = async (item, viewerId) => {
  if (!item.hiddenAt || item.authorId === viewerId) return false;
  const viewer = viewerId && (await prisma.user.findUnique({ where: { id: viewerId }, select: { role: true } }));
  return viewer?.role !== 'ADMIN';
};
