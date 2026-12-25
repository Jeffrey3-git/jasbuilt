export const MAX_LEVEL = 3;

/**
 * Nests a flat, oldest-first list of replies by `parentId`. Answers to the deepest
 * level sit beside what they answer, with `answering` naming that person.
 */
export const nestReplies = (replies) => {
  const roots = [];
  const nodes = new Map();

  for (const reply of replies) {
    const parent = nodes.get(reply.parentId);
    const node = { reply, children: [], level: 1, siblings: roots };
    if (parent) {
      const full = parent.level === MAX_LEVEL;
      node.level = full ? MAX_LEVEL : parent.level + 1;
      node.siblings = full ? parent.siblings : parent.children;
      if (full) node.answering = parent.reply.user?.username;
    }
    node.siblings.push(node);
    nodes.set(reply.id, node);
  }
  return roots;
};
