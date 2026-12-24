import { prisma } from '../prisma/client.js';
import { viewerUpvote } from '../prisma/viewerUpvote.js';
import { publicCounts, visible } from '../prisma/visibility.js';

/**
 * @route   POST /api/projects
 * @desc    Submit a new student project showcase
 * @access  Private (Requires valid JWT)
 */
export const createProject = async (req, res, next) => {
  try {
    // 1. Structural Check: Ensure a file was actually uploaded
    if (!req.file) {
      return res.status(400).json({ message: 'A project screenshot image upload is required.' });
    }

    // 'techStack' is the name the frontend FormData appends under; maps to the schema's 'tags' field
    const { title, description, githubUrl, liveUrl, techStack, feedbackRequest } = req.body;

    if (!title || !description || !githubUrl || !techStack) {
      return res.status(400).json({ message: 'Missing core descriptive text fields.' });
    }

    const parsedTags = typeof techStack === 'string' ? JSON.parse(techStack) : techStack;

    // 2. Database Insertion with Live Cloudinary CDN URL
    const newProject = await prisma.project.create({
      data: {
        title,
        description,
        imageUrl: req.file.path, // The highly optimized secure CDN link from Cloudinary
        githubUrl,
        liveUrl,
        tags: parsedTags, // Maps perfectly to Prisma schema's 'tags' property string array
        feedbackRequest: feedbackRequest?.trim() ? feedbackRequest.trim() : null,
        authorId: req.user.id
      },
      include: {
        author: {
          select: { username: true, name: true, school: true, avatarUrl: true }
        }
      }
    });

    res.status(201).json({
      message: 'Project successfully shipped to JASBuilt!',
      project: newProject
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @route   GET /api/projects
 * @desc    Fetch all projects sorted by newest entries with aggregate upvote counts
 * @access  Public
 */
export const getAllProjects = async (req, res, next) => {
  try {
    const { tag, school, seekingFeedback } = req.query;

    // Dynamic Filter Build Engine (Tech Industry Pattern)
    const whereClause = { ...visible };

    if (tag) {
      whereClause.tags = { has: tag };
    }
    if (school) {
      whereClause.author = { school: school.toUpperCase() };
    }
    if (seekingFeedback === 'true') {
      whereClause.feedbackRequest = { not: null };
    }

    const projects = await prisma.project.findMany({
      where: whereClause,
      include: {
        author: {
          select: { username: true, name: true, school: true, avatarUrl: true }
        },
        _count: publicCounts, // Keeps queries lightning fast via relational aggregates
        ...viewerUpvote(req.viewerId)
      },
      orderBy: {
        createdAt: 'desc' // Ensures newest community submissions bubble up first
      }
    });

    res.status(200).json(projects);
  } catch (error) {
    next(error);
  }
};

/**
 * @route   GET /api/projects/leaderboard
 * @desc    Fetch top 20 projects sorted by aggregate upvote counts
 * @access  Public
 */
export const getLeaderboard = async (req, res, next) => {
  try {
    const projects = await prisma.project.findMany({
      where: visible,
      include: {
        author: { 
          select: { username: true, name: true, school: true, avatarUrl: true } 
        },
        _count: publicCounts
      },
      orderBy: {
        upvotes: {
          _count: 'desc' // 🔥 Dynamic count aggregation sorting
        }
      },
      take: 20
    });
    res.status(200).json(projects);
  } catch (error) { 
    next(error); 
  }
};

/**
 * @route   GET /api/projects/:id
 * @desc    Fetch a single project detail profile along with its comments
 * @access  Public
 */
export const getProjectById = async (req, res, next) => {
  try {
    const { id } = req.params;

    const project = await prisma.project.findUnique({
      where: { id },
      include: {
        // Fetch the profile of the student who built it
        author: { 
          select: { username: true, name: true, school: true, avatarUrl: true } 
        },
        // Pull down all related feedback comments chronologically
        comments: {
          where: visible,
          include: { 
            user: { select: { username: true, name: true, avatarUrl: true } } 
          },
          orderBy: { createdAt: 'desc' }
        },
        // Aggregate statistics for the UI pills
        _count: publicCounts,
        ...viewerUpvote(req.viewerId)
      }
    });

    if (!project) {
      return res.status(404).json({ message: 'Project build profile not found.' });
    }

    // Hidden projects stay visible to their author (with a notice) and to admins.
    if (project.hiddenAt && project.authorId !== req.viewerId) {
      const viewer =
        req.viewerId && (await prisma.user.findUnique({ where: { id: req.viewerId }, select: { role: true } }));
      if (viewer?.role !== 'ADMIN') {
        return res.status(404).json({ message: 'Project build profile not found.' });
      }
    }

    res.status(200).json(project);
  } catch (error) {
    next(error);
  }
};

/**
 * @route   POST /api/projects/:id/upvote
 * @desc    Atomic upvote tracker using your compound unique index architecture
 * @access  Private (Requires protect middleware)
 */
export const toggleUpvote = async (req, res, next) => {
  try {
    const { id: projectId } = req.params;
    const userId = req.user.id;

    // Verify project exists
    const project = await prisma.project.findFirst({ where: { id: projectId, ...visible } });
    if (!project) return res.status(404).json({ message: 'Project not found.' });

    // Check for existing upvote relation
    const existingUpvote = await prisma.upvote.findUnique({
      where: {
        userId_projectId: { userId, projectId }
      }
    });

    if (existingUpvote) {
      // Undo action if clicked again
      await prisma.upvote.delete({
        where: {
          userId_projectId: { userId, projectId }
        }
      });
      return res.status(200).json({ upvoted: false });
    }

    // Insert new interaction
    await prisma.upvote.create({
      data: { userId, projectId }
    });

    res.status(201).json({ upvoted: true });
  } catch (error) {
    next(error);
  }
};
