import { prisma } from '../prisma/client.js';

const PAGE_SIZE = 50;
const authorSelect = { select: { username: true, school: true, suspendedAt: true } };

const searchTerm = (req) => (typeof req.query.q === 'string' ? req.query.q.trim() : '');
const contains = (value) => ({ contains: value, mode: 'insensitive' });

// GET /api/admin/stats
export const getStats = async (req, res, next) => {
  try {
    const [openReports, users, projects, discussions, hiddenProjects, suspendedUsers, pendingNews, pendingOpportunities] = await Promise.all([
      prisma.report.count({ where: { status: 'OPEN' } }),
      prisma.user.count(),
      prisma.project.count(),
      prisma.thread.count(),
      prisma.project.count({ where: { hiddenAt: { not: null } } }),
      prisma.user.count({ where: { suspendedAt: { not: null } } }),
      prisma.newsStory.count({ where: { status: 'PENDING' } }),
      prisma.opportunity.count({ where: { status: 'PENDING' } })
    ]);
    res.json({ openReports, users, projects, discussions, hiddenProjects, suspendedUsers, pendingNews, pendingOpportunities });
  } catch (error) {
    next(error);
  }
};

// GET /api/admin/reports — open reports, oldest first so nothing gets buried
export const getReports = async (req, res, next) => {
  try {
    const reports = await prisma.report.findMany({
      where: { status: 'OPEN' },
      orderBy: { createdAt: 'asc' },
      take: 200,
      select: {
        id: true,
        reason: true,
        details: true,
        createdAt: true,
        reporter: { select: { username: true } },
        project: { select: { id: true, title: true, description: true, imageUrl: true, author: authorSelect } },
        comment: { select: { id: true, content: true, projectId: true, user: authorSelect } },
        thread: { select: { id: true, title: true, body: true, author: authorSelect } },
        reply: { select: { id: true, content: true, threadId: true, user: authorSelect } },
        joinRequest: { select: { id: true, message: true, project: { select: { id: true } }, user: authorSelect } },
        teamPost: { select: { id: true, note: true, needs: true, opportunityId: true, user: authorSelect } },
        teamRequest: { select: { id: true, message: true, teamPost: { select: { opportunityId: true } }, user: authorSelect } },
        opportunity: {
          select: { id: true, title: true, description: true, organization: true, url: true, submittedBy: authorSelect }
        }
      }
    });
    res.json(reports);
  } catch (error) {
    next(error);
  }
};

// POST /api/admin/reports/:id/dismiss — closes every open report on the same item
export const dismissReport = async (req, res, next) => {
  try {
    const report = await prisma.report.findUnique({ where: { id: req.params.id } });
    if (!report) return res.status(404).json({ message: 'Report not found.' });

    await prisma.report.updateMany({
      where: {
        projectId: report.projectId,
        commentId: report.commentId,
        threadId: report.threadId,
        replyId: report.replyId,
        opportunityId: report.opportunityId,
        joinRequestId: report.joinRequestId,
        teamPostId: report.teamPostId,
        teamRequestId: report.teamRequestId,
        status: 'OPEN'
      },
      data: { status: 'DISMISSED', resolvedAt: new Date() }
    });
    res.json({ dismissed: true });
  } catch (error) {
    next(error);
  }
};

// PATCH /api/admin/{projects,comments,threads,replies,requests,team-posts,team-requests}/:id — body: { hidden: boolean }
const setHidden = (model, reportKey) => async (req, res, next) => {
  try {
    const { hidden } = req.body ?? {};
    const { id } = req.params;
    if (typeof hidden !== 'boolean') {
      return res.status(400).json({ message: '"hidden" must be true or false.' });
    }

    const now = new Date();
    const [item] = await prisma.$transaction([
      prisma[model].update({
        where: { id },
        data: { hiddenAt: hidden ? now : null },
        select: { id: true, hiddenAt: true }
      }),
      // Hiding settles the open reports about it.
      ...(hidden
        ? [
            prisma.report.updateMany({
              where: { [reportKey]: id, status: 'OPEN' },
              data: { status: 'ACTIONED', resolvedAt: now }
            })
          ]
        : [])
    ]);
    res.json(item);
  } catch (error) {
    if (error.code === 'P2025') return res.status(404).json({ message: 'Not found.' });
    next(error);
  }
};
export const setProjectHidden = setHidden('project', 'projectId');
export const setCommentHidden = setHidden('comment', 'commentId');
export const setThreadHidden = setHidden('thread', 'threadId');
export const setReplyHidden = setHidden('reply', 'replyId');
export const setJoinRequestHidden = setHidden('joinRequest', 'joinRequestId');
export const setTeamPostHidden = setHidden('teamPost', 'teamPostId');
export const setTeamRequestHidden = setHidden('teamRequest', 'teamRequestId');

// GET /api/admin/projects?q=
export const getProjects = async (req, res, next) => {
  try {
    const q = searchTerm(req);
    const projects = await prisma.project.findMany({
      where: q ? { OR: [{ title: contains(q) }, { author: { username: contains(q) } }] } : {},
      orderBy: { createdAt: 'desc' },
      take: PAGE_SIZE,
      select: {
        id: true,
        title: true,
        imageUrl: true,
        createdAt: true,
        hiddenAt: true,
        author: authorSelect,
        _count: { select: { reports: { where: { status: 'OPEN' } } } }
      }
    });
    res.json(projects);
  } catch (error) {
    next(error);
  }
};

// GET /api/admin/threads?q=
export const getThreads = async (req, res, next) => {
  try {
    const q = searchTerm(req);
    const threads = await prisma.thread.findMany({
      where: q ? { OR: [{ title: contains(q) }, { author: { username: contains(q) } }] } : {},
      orderBy: { createdAt: 'desc' },
      take: PAGE_SIZE,
      select: {
        id: true,
        title: true,
        createdAt: true,
        hiddenAt: true,
        author: { select: { username: true, avatarUrl: true } },
        _count: { select: { reports: { where: { status: 'OPEN' } } } }
      }
    });
    res.json(threads);
  } catch (error) {
    next(error);
  }
};

// GET /api/admin/comments?q= — hidden comments and replies, most recently hidden first.
// Each has either a `project` (comment) or a `thread` (reply).
export const getHiddenComments = async (req, res, next) => {
  try {
    const q = searchTerm(req);
    const query = (parent) => ({
      where: {
        hiddenAt: { not: null },
        ...(q && { OR: [{ content: contains(q) }, { user: { username: contains(q) } }] })
      },
      orderBy: { hiddenAt: 'desc' },
      take: PAGE_SIZE,
      select: {
        id: true,
        content: true,
        hiddenAt: true,
        user: { select: { username: true, avatarUrl: true } },
        [parent]: { select: { id: true, title: true } }
      }
    });
    const [comments, replies] = await Promise.all([
      prisma.comment.findMany(query('project')),
      prisma.reply.findMany(query('thread'))
    ]);
    res.json([...comments, ...replies].sort((a, b) => b.hiddenAt - a.hiddenAt).slice(0, PAGE_SIZE));
  } catch (error) {
    next(error);
  }
};

// GET /api/admin/users?q=
export const getUsers = async (req, res, next) => {
  try {
    const q = searchTerm(req);
    const users = await prisma.user.findMany({
      where: q ? { OR: [{ username: contains(q) }, { name: contains(q) }] } : {},
      orderBy: { createdAt: 'desc' },
      take: PAGE_SIZE,
      select: {
        id: true,
        username: true,
        name: true,
        school: true,
        avatarUrl: true,
        role: true,
        suspendedAt: true,
        createdAt: true,
        _count: { select: { projects: true, comments: true } }
      }
    });
    res.json(users);
  } catch (error) {
    next(error);
  }
};

// PATCH /api/admin/users/:id — body: { suspended: boolean }
export const setUserSuspended = async (req, res, next) => {
  try {
    const { suspended } = req.body ?? {};
    if (typeof suspended !== 'boolean') {
      return res.status(400).json({ message: '"suspended" must be true or false.' });
    }

    const target = await prisma.user.findUnique({ where: { id: req.params.id }, select: { role: true } });
    if (!target) return res.status(404).json({ message: 'User not found.' });
    if (target.role === 'ADMIN') {
      return res.status(400).json({ message: "Admin accounts can't be suspended." });
    }

    const user = await prisma.user.update({
      where: { id: req.params.id },
      data: { suspendedAt: suspended ? new Date() : null },
      select: { id: true, suspendedAt: true }
    });
    res.json(user);
  } catch (error) {
    next(error);
  }
};
