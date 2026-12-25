import { prisma } from '../prisma/client.js';
import { visible } from '../prisma/visibility.js';
import { notify } from '../services/notify.js';

const MAX_COMMENT = 2000;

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