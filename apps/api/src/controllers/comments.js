import { prisma } from '../prisma/client.js';
import { visible } from '../prisma/visibility.js';
import { notify } from '../services/notify.js';

const MAX_COMMENT = 4000; // Room for a guided review, which arrives as one comment

/**
 * @route   POST /api/projects/:id/comments
 * @desc    Submit feedback on a student project using the 'content' schema mapping
 */
export const createComment = async (req, res, next) => {
  try {
    const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
    const { id: projectId } = req.params;

    if (!content || content.length > MAX_COMMENT) {
      return res.status(400).json({ message: `Write a comment of up to ${MAX_COMMENT} characters.` });
    }

    const project = await prisma.project.findFirst({ where: { id: projectId, ...visible }, select: { authorId: true } });
    if (!project) return res.status(404).json({ message: 'Project not found.' });

    const comment = await prisma.comment.create({
      data: { 
        content, 
        userId: req.user.id, 
        projectId 
      },
      include: { 
        user: { select: { username: true, name: true, avatarUrl: true } } 
      }
    });

    await notify('COMMENT', { to: project.authorId, from: req.user.id, commentId: comment.id });
    res.status(201).json(comment);
  } catch (error) { 
    next(error); 
  }
};

/**
 * @route   PATCH /api/comments/:id/helpful
 * @desc    Mark a comment on your project as helpful, or take that back
 * @access  Private (project owner only)
 */
export const setCommentHelpful = async (req, res, next) => {
  try {
    const { helpful } = req.body ?? {};
    if (typeof helpful !== 'boolean') return res.status(400).json({ message: 'Say whether it was helpful.' });

    const { id } = req.params;
    const comment = await prisma.comment.findFirst({
      where: { id, ...visible, project: visible },
      select: { userId: true, project: { select: { authorId: true } } }
    });
    if (!comment) return res.status(404).json({ message: 'That comment was removed.' });
    if (comment.project.authorId !== req.user.id) {
      return res.status(403).json({ message: 'Only the builder can mark comments as helpful.' });
    }
    if (comment.userId === req.user.id) {
      return res.status(400).json({ message: "You can't mark your own comment as helpful." });
    }

    // Only a real change counts, so a double click doesn't notify twice
    const { count } = await prisma.comment.updateMany({
      where: { id, helpfulAt: helpful ? null : { not: null } },
      data: { helpfulAt: helpful ? new Date() : null }
    });
    if (count && helpful) await notify('HELPFUL', { to: comment.userId, from: req.user.id, commentId: id });
    if (count && !helpful) await prisma.notification.deleteMany({ where: { type: 'HELPFUL', commentId: id } });
    res.status(200).json({ helpful });
  } catch (error) {
    next(error);
  }
};
