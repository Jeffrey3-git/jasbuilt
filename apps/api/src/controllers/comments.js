import { prisma } from '../prisma/client.js';
import { visible } from '../prisma/visibility.js';

/**
 * @route   POST /api/projects/:id/comments
 * @desc    Submit feedback on a student project using the 'content' schema mapping
 */
export const createComment = async (req, res, next) => {
  try {
    const { content } = req.body;
    const { id: projectId } = req.params;

    if (!content || content.trim() === '') {
      return res.status(400).json({ error: 'Comment content is required' });
    }

    const project = await prisma.project.findFirst({ where: { id: projectId, ...visible }, select: { id: true } });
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

    res.status(201).json(comment);
  } catch (error) { 
    next(error); 
  }
};