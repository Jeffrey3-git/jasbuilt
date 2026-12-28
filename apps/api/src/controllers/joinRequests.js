import { prisma } from '../prisma/client.js';
import { visible } from '../prisma/visibility.js';
import { notify } from '../services/notify.js';

const MAX_MESSAGE = 1000;
const MAX_PENDING = 10; // Per person, so nobody can message every project at once
const LIST_SIZE = 100;

const text = (value) => (typeof value === 'string' ? value.trim() : '');
const person = { username: true, name: true, school: true, avatarUrl: true };

// Email addresses leave the server only here, and only once the owner has accepted.
const withContact = ({ email, ...user }, status) => (status === 'ACCEPTED' ? { ...user, email } : user);

// Offers to help with a project, and requests to join a hackathon team, are answered the same way
const PROJECT = {
  model: 'joinRequest', source: 'joinRequestId', accepted: 'REQUEST_ACCEPTED',
  ownedBy: (userId) => ({ project: { authorId: userId } })
};
const TEAM = {
  model: 'teamRequest', source: 'teamRequestId', accepted: 'TEAM_ACCEPTED',
  ownedBy: (userId) => ({ teamPost: { userId } })
};

/**
 * @route   POST /api/projects/:id/requests
 * @desc    Offer to help with a project, for one of the roles it is looking for
 * @access  Private
 */
export const createJoinRequest = async (req, res, next) => {
  try {
    const role = text(req.body?.role);
    const message = text(req.body?.message);
    if (!message || message.length > MAX_MESSAGE) {
      return res.status(400).json({ message: `Write a short message, up to ${MAX_MESSAGE} characters.` });
    }

    const project = await prisma.project.findFirst({
      where: { id: req.params.id, ...visible },
      select: { authorId: true, lookingFor: true }
    });
    if (!project) return res.status(404).json({ message: 'Project not found.' });
    if (project.authorId === req.user.id) return res.status(400).json({ message: 'This is your own project.' });
    if (!project.lookingFor.includes(role)) {
      return res.status(400).json({ message: 'Choose one of the roles this project is looking for.' });
    }

    const pending = await prisma.joinRequest.count({ where: { userId: req.user.id, status: 'PENDING', ...visible } });
    if (pending >= MAX_PENDING) {
      return res.status(429).json({ message: `You have ${MAX_PENDING} requests waiting. Withdraw one or wait for a reply.` });
    }

    const request = await prisma.joinRequest.create({
      data: { role, message, userId: req.user.id, projectId: req.params.id },
      select: { id: true, role: true, status: true }
    });
    await notify('REQUEST', { to: project.authorId, from: req.user.id, joinRequestId: request.id });
    res.status(201).json(request);
  } catch (error) {
    if (error.code === 'P2002') return res.status(409).json({ message: "You've already sent a request for this project." });
    next(error);
  }
};

/**
 * @route   GET /api/requests
 * @desc    Requests for my projects and hackathon teams, and requests I have sent
 * @access  Private
 */
export const getJoinRequests = async (req, res, next) => {
  try {
    const shared = { id: true, message: true, status: true, createdAt: true };
    const fields = { ...shared, role: true };
    const contact = { select: { ...person, email: true } };
    const team = { select: { open: true, opportunity: { select: { id: true, title: true } }, user: contact } };
    const project = { id: true, title: true };
    const latest = { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: LIST_SIZE };

    const [received, sent, teamReceived, teamSent] = await Promise.all([
      prisma.joinRequest.findMany({
        where: { project: { authorId: req.user.id }, user: { suspendedAt: null }, ...visible },
        select: { ...fields, project: { select: project }, user: { select: { ...person, email: true } } },
        ...latest
      }),
      prisma.joinRequest.findMany({
        where: { userId: req.user.id, ...visible },
        select: { ...fields, project: { select: { ...project, author: { select: { ...person, email: true } } } } },
        ...latest
      }),
      prisma.teamRequest.findMany({
        where: { ...TEAM.ownedBy(req.user.id), user: { suspendedAt: null }, ...visible },
        select: { ...shared, teamPost: team, user: contact },
        ...latest
      }),
      prisma.teamRequest.findMany({
        where: { userId: req.user.id, ...visible },
        select: { ...shared, teamPost: team },
        ...latest
      })
    ]);

    // `user` is whoever is on the other side
    const teamRow = ({ teamPost, ...request }, other) => ({
      ...request, hackathon: teamPost.opportunity, teamOpen: teamPost.open, user: withContact(other, request.status)
    });

    res.status(200).json({
      received: received.map((request) => ({ ...request, user: withContact(request.user, request.status) })),
      sent: sent.map((request) => ({
        ...request,
        project: { ...request.project, author: withContact(request.project.author, request.status) }
      })),
      teamReceived: teamReceived.map((request) => teamRow(request, request.user)),
      teamSent: teamSent.map((request) => teamRow(request, request.teamPost.user))
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @route   PATCH /api/requests/:id and /api/team-requests/:id
 * @desc    Accept or decline. Accepting shares both email addresses, so it can't be undone;
 *          a declined request can still be accepted later.
 * @access  Private (whoever it was sent to)
 */
const answer = ({ model, source, accepted, ownedBy }) => async (req, res, next) => {
  try {
    const { status } = req.body ?? {};
    if (!['ACCEPTED', 'DECLINED'].includes(status)) {
      return res.status(400).json({ message: 'Choose accept or decline.' });
    }

    const { count } = await prisma[model].updateMany({
      where: {
        id: req.params.id,
        ...visible,
        ...ownedBy(req.user.id),
        status: { in: status === 'ACCEPTED' ? ['PENDING', 'DECLINED'] : ['PENDING'] }
      },
      data: { status }
    });
    if (!count) return res.status(404).json({ message: 'That request is no longer waiting for an answer.' });

    const { userId, user } = await prisma[model].findUnique({
      where: { id: req.params.id },
      select: { userId: true, user: { select: { ...person, email: true } } }
    });
    if (status === 'ACCEPTED') {
      await notify(accepted, { to: userId, from: req.user.id, [source]: req.params.id });
    }
    res.status(200).json({ status, user: withContact(user, status) });
  } catch (error) {
    next(error);
  }
};

/**
 * @route   DELETE /api/requests/:id and /api/team-requests/:id
 * @desc    Withdraw a request that hasn't been answered
 * @access  Private (sender only)
 */
const withdraw = ({ model }) => async (req, res, next) => {
  try {
    const mine = { id: req.params.id, userId: req.user.id, status: 'PENDING', ...visible };
    // A reported message is only hidden, so withdrawing it can't destroy what an admin needs to see
    const { count: deleted } = await prisma[model].deleteMany({ where: { ...mine, reports: { none: {} } } });
    const { count: hidden } = await prisma[model].updateMany({ where: mine, data: { hiddenAt: new Date() } });
    if (!deleted && !hidden) return res.status(404).json({ message: 'Only a request that is still waiting can be withdrawn.' });
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};

export const answerJoinRequest = answer(PROJECT);
export const answerTeamRequest = answer(TEAM);
export const withdrawJoinRequest = withdraw(PROJECT);
export const withdrawTeamRequest = withdraw(TEAM);
