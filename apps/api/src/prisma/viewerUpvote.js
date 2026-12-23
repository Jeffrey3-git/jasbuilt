/**
 * Prisma `include` fragment: adds only the signed-in viewer's own upvote to a
 * project, so `upvotes.length > 0` means "you upvoted this". Empty for
 * anonymous viewers, and never exposes who else voted.
 */
export const viewerUpvote = (viewerId) =>
  viewerId ? { upvotes: { where: { userId: viewerId }, select: { id: true } } } : {};
