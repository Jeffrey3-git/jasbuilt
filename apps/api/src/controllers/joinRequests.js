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
 * @desc    Requests for my projects, and requests I have sent
 * @access  Private
 */
export const getJoinRequests = async (req, res, next) => {
  try {
    const fields = { id: true, role: true, message: true, status: true, createdAt: true };
    const project = { id: true, title: true };
    const latest = { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: LIST_SIZE };

    const [received, sent] = await Promise.all([
      prisma.joinRequest.findMany({
        where: { project: { authorId: req.user.id }, user: { suspendedAt: null }, ...visible },
        select: { ...fields, project: { select: project }, user: { select: { ...person, email: true } } },
        ...latest
      }),
      prisma.joinRequest.findMany({
        where: { userId: req.user.id, ...visible },
        select: { ...fields, project: { select: { ...project, author: { select: { ...person, email: true } } } } },
        ...latest
      })
    ]);

    res.status(200).json({
      received: received.map((request) => ({ ...request, user: withContact(request.user, request.status) })),
      sent: sent.map((request) => ({
        ...request,
        project: { ...request.project, author: withContact(request.project.author, request.status) }
      }))
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @route   PATCH /api/requests/:id
 * @desc    Accept or decline. Accepting shares both email addresses, so it can't be undone;
 *          a declined request can still be accepted later.
 * @access  Private (project owner only)
 */
export const answerJoinRequest = async (req, res, next) => {
  try {
    const { status } = req.body ?? {};
    if (!['ACCEPTED', 'DECLINED'].includes(status)) {
      return res.status(400).json({ message: 'Choose accept or decline.' });
    }

    const { count } = await prisma.joinRequest.updateMany({
      where: {
        id: req.params.id,
        ...visible,
        project: { authorId: req.user.id },
        status: { in: status === 'ACCEPTED' ? ['PENDING', 'DECLINED'] : ['PENDING'] }
      },
      data: { status }
    });
    if (!count) return res.status(404).json({ message: 'That request is no longer waiting for an answer.' });

    const { userId, user } = await prisma.joinRequest.findUnique({
      where: { id: req.params.id },
      select: { userId: true, user: { select: { ...person, email: true } } }
    });
    if (status === 'ACCEPTED') {
      await notify('REQUEST_ACCEPTED', { to: userId, from: req.user.id, joinRequestId: req.params.id });
    }
    res.status(200).json({ status, user: withContact(user, status) });
  } catch (error) {
    next(error);
  }
};

/**
 * @route   DELETE /api/requests/:id
 * @desc    Withdraw a request that hasn't been answered
 * @access  Private (sender only)
 */
export const withdrawJoinRequest = async (req, res, next) => {
  try {
    const mine = { id: req.params.id, userId: req.user.id, status: 'PENDING', ...visible };
    // A reported message is only hidden, so withdrawing it can't destroy what an admin needs to see
    const { count: deleted } = await prisma.joinRequest.deleteMany({ where: { ...mine, reports: { none: {} } } });
    const { count: hidden } = await prisma.joinRequest.updateMany({ where: mine, data: { hiddenAt: new Date() } });
    if (!deleted && !hidden) return res.status(404).json({ message: 'Only a request that is still waiting can be withdrawn.' });
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};
