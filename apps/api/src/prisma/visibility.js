/** Content an admin has hidden never appears in public responses or counts. */
export const visible = { hiddenAt: null };

export const publicCounts = {
  select: { upvotes: true, comments: { where: visible } }
};
