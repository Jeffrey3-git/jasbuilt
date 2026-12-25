import { prisma } from '../prisma/client.js';
import { viewerUpvote } from '../prisma/viewerUpvote.js';
import { cleanUrl } from '../services/links.js';
import { deleteScreenshot, saveScreenshot } from '../services/images.js';
import { isHiddenFrom, publicCounts, visible } from '../prisma/visibility.js';

const LIMITS = { title: 100, description: 3000, feedbackRequest: 1000, lookingNote: 300 };
const NAMES = { title: 'project name', description: 'description', feedbackRequest: 'question for reviewers', lookingNote: 'note about who you need' };
const MAX_TAGS = 16;

// Keep in step with PROJECT_ROLES in packages/shared
const ROLES = [
  'Tester', 'Frontend developer', 'Backend developer', 'Mobile developer',
  'UI/UX designer', 'Data & AI developer', 'Technical writer', 'Mentor'
];
const ANY_ROLE = 'any';

// Cloudinary answers 400 when the file isn't really an image it can read.
const isUnreadableImage = (error) => error.http_code === 400;
const UNREADABLE = "That file couldn't be read as an image. Try another one.";

// Forms with files send line breaks as \r\n, which would count twice towards a limit
const text = (value) => (typeof value === 'string' ? value.replaceAll('\r\n', '\n').trim() : '');

const readList = (value) => {
  try {
    const tags = JSON.parse(value);
    if (!Array.isArray(tags)) return [];
    // "Flutter" and "flutter" are one technology; the first spelling stays
    const byName = new Map();
    for (const tag of tags.map(text).filter(Boolean)) {
      if (!byName.has(tag.toLowerCase())) byName.set(tag.toLowerCase(), tag);
    }
    return [...byName.values()];
  } catch {
    return [];
  }
};

/** Checks a submission. Returns { data } or { message } saying what to fix. */
const readProject = (body = {}) => {
  const data = {
    title: text(body.title),
    description: text(body.description),
    feedbackRequest: text(body.feedbackRequest) || null,
    githubUrl: cleanUrl(text(body.githubUrl)),
    liveUrl: text(body.liveUrl) ? cleanUrl(text(body.liveUrl)) : null,
    tags: readList(body.techStack), // The form's name for the schema's 'tags'
    lookingFor: readList(body.lookingFor)
  };
  data.lookingNote = (data.lookingFor.length && text(body.lookingNote)) || null; // Means nothing without a role

  if (!data.title || !data.description) return { message: 'Add a project name and a description.' };
  for (const [field, max] of Object.entries(LIMITS)) {
    if (data[field]?.length > max) return { message: `The ${NAMES[field]} can be up to ${max} characters.` };
  }
  if (!data.githubUrl || (text(body.liveUrl) && !data.liveUrl)) {
    return { message: 'Links must be full addresses that start with https://' };
  }
  if (!data.tags.length || data.tags.length > MAX_TAGS || data.tags.some((tag) => tag.length > 30)) {
    return { message: `Pick between 1 and ${MAX_TAGS} technologies.` };
  }
  if (data.lookingFor.some((role) => !ROLES.includes(role))) return { message: 'Choose who you need from the list.' };
  return { data };
};

/**
 * @route   POST /api/projects
 * @desc    Submit a new student project showcase
 * @access  Private (Requires valid JWT)
 */
export const createProject = async (req, res, next) => {
  try {
    const { data, message } = readProject(req.body);
    if (message) return res.status(400).json({ message });

    const imageUrl = await saveScreenshot(req.file.buffer);

    const newProject = await prisma.project.create({
      data: { ...data, imageUrl, authorId: req.user.id },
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
    if (isUnreadableImage(error)) return res.status(400).json({ message: UNREADABLE });
    next(error);
  }
};

/** The signed-in person's own project, or null after answering the request. */
const findOwnProject = async (req, res) => {
  const project = await prisma.project.findUnique({ where: { id: req.params.id } });
  if (project?.authorId === req.user.id) return project;

  if (!project || project.hiddenAt) res.status(404).json({ message: 'Project not found.' });
  else res.status(403).json({ message: 'You can only change your own projects.' });
  return null;
};

/**
 * @route   PATCH /api/projects/:id
 * @desc    Edit a project; the screenshot stays unless a new one is sent
 * @access  Private (author only)
 */
export const updateProject = async (req, res, next) => {
  try {
    const project = await findOwnProject(req, res);
    if (!project) return;

    const { data, message } = readProject(req.body);
    if (message) return res.status(400).json({ message });

    if (req.file) data.imageUrl = await saveScreenshot(req.file.buffer);
    const updated = await prisma.project.update({ where: { id: project.id }, data });
    if (req.file) await deleteScreenshot(project.imageUrl);

    res.status(200).json({ project: updated });
  } catch (error) {
    if (isUnreadableImage(error)) return res.status(400).json({ message: UNREADABLE });
    next(error);
  }
};

/**
 * @route   DELETE /api/projects/:id
 * @desc    Delete a project with its upvotes, comments and screenshot
 * @access  Private (author only)
 */
export const deleteProject = async (req, res, next) => {
  try {
    const project = await findOwnProject(req, res);
    if (!project) return;

    await prisma.project.delete({ where: { id: project.id } });
    await deleteScreenshot(project.imageUrl);
    res.status(204).end();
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
    const { seekingFeedback } = req.query;
    const tag = text(req.query.tag);
    const school = text(req.query.school);
    const role = text(req.query.role);

    // Dynamic Filter Build Engine (Tech Industry Pattern)
    const whereClause = { ...visible };

    if (tag) {
      whereClause.tags = { has: tag };
    }
    if (school) {
      whereClause.author = { school: school.toUpperCase() };
    }
    if (role) {
      whereClause.lookingFor = role === ANY_ROLE ? { isEmpty: false } : { has: role };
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
        ...viewerUpvote(req.viewerId),
        // Only the viewer's own request, never anyone else's
        ...(req.viewerId && {
          joinRequests: { where: { userId: req.viewerId, ...visible }, select: { id: true, role: true, status: true } }
        })
      }
    });

    if (!project || (await isHiddenFrom(project, req.viewerId))) {
      return res.status(404).json({ message: 'Project build profile not found.' });
    }

    if (req.viewerId && project.authorId === req.viewerId) {
      project.pendingRequests = await prisma.joinRequest.count({
        where: { projectId: id, status: 'PENDING', user: { suspendedAt: null }, ...visible }
      });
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
