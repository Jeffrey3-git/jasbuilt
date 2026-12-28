import { prisma } from '../prisma/client.js';
import { visible } from '../prisma/visibility.js';
import { uniqueNames } from '../services/lists.js';
import { notify } from '../services/notify.js';
import { trackRecord } from './people.js';

// Keep in step with TEAM_ROLES in packages/shared
const ROLES = [
  'Frontend developer', 'Backend developer', 'Mobile developer', 'UI/UX designer',
  'Data & AI developer', 'Hardware builder', 'Pitch & slides', 'Team lead'
];
const MAX_NOTE = 300;
const MAX_MESSAGE = 1000;
const MAX_PENDING = 10; // Per person, so nobody can message everyone at once
const LIST_SIZE = 100;

const text = (value) => (typeof value === 'string' ? value.trim() : '');
const listedPost = { ...visible, open: true, user: { suspendedAt: null } };
const openHackathon = () => ({ type: 'HACKATHON', status: 'PUBLISHED', expiresAt: { gte: new Date() } });
const CLOSED = 'That hackathon is closed or no longer listed.';

/** How many people are looking, for the opportunities list. */
export const lookingCount = { select: { teamPosts: { where: listedPost } } };

const postFields = { id: true, brings: true, needs: true, note: true, createdAt: true };

/**
 * @route   GET /api/opportunities/:id/team
 * @desc    People looking for teammates for one hackathon, and my own post
 * @access  Private
 */
export const getTeam = async (req, res, next) => {
  try {
    const hackathon = await prisma.opportunity.findFirst({
      where: { id: req.params.id, ...openHackathon() },
      select: { id: true, title: true, organization: true, location: true, eventDate: true, deadline: true }
    });
    if (!hackathon) return res.status(404).json({ message: CLOSED });

    const [mine, me, posts] = await Promise.all([
      prisma.teamPost.findUnique({
        where: { userId_opportunityId: { userId: req.user.id, opportunityId: hackathon.id } },
        select: {
          ...postFields, open: true, hiddenAt: true,
          _count: { select: { requests: { where: { status: 'PENDING', ...visible, user: { suspendedAt: null } } } } }
        }
      }),
      prisma.user.findUnique({ where: { id: req.user.id }, select: { skills: true } }),
      prisma.teamPost.findMany({
        where: { opportunityId: hackathon.id, ...listedPost, NOT: { userId: req.user.id } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: LIST_SIZE,
        select: {
          ...postFields,
          user: { select: { username: true, name: true, school: true, avatarUrl: true, skills: true, _count: trackRecord } },
          requests: { where: { userId: req.user.id }, select: { status: true } }
        }
      })
    ]);

    res.json({
      hackathon,
      mine: mine && { ...mine, _count: undefined, pending: mine._count.requests },
      hasSkills: me.skills.length > 0,
      posts: posts.map(({ requests, ...post }) => ({ ...post, myRequest: requests[0]?.status ?? null }))
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @route   PUT /api/opportunities/:id/team
 * @desc    Look for teammates, or change or reopen my post. Body: { brings, needs, note }
 * @access  Private
 */
export const saveTeamPost = async (req, res, next) => {
  try {
    const data = { brings: uniqueNames(req.body?.brings), needs: uniqueNames(req.body?.needs), note: text(req.body?.note) || null };
    if (!data.brings.length || !data.needs.length || [...data.brings, ...data.needs].some((role) => !ROLES.includes(role))) {
      return res.status(400).json({ message: 'Choose what you bring and who you need.' });
    }
    if (data.note?.length > MAX_NOTE) return res.status(400).json({ message: `Keep the note to ${MAX_NOTE} characters.` });

    const { id: opportunityId } = req.params;
    if (!(await prisma.opportunity.count({ where: { id: opportunityId, ...openHackathon() } }))) {
      return res.status(404).json({ message: CLOSED });
    }

    const where = { userId_opportunityId: { userId: req.user.id, opportunityId } };
    const existing = await prisma.teamPost.findUnique({ where, select: { hiddenAt: true } });
    if (existing?.hiddenAt) return res.status(403).json({ message: 'An admin removed your post for this hackathon.' });

    await prisma.teamPost.upsert({
      where,
      create: { ...data, userId: req.user.id, opportunityId },
      update: { ...data, open: true }
    });
    res.json({ open: true });
  } catch (error) {
    next(error);
  }
};

/**
 * @route   DELETE /api/opportunities/:id/team
 * @desc    Stop looking. The post stays stored, so accepted teammates keep each other's contact.
 * @access  Private
 */
export const closeTeamPost = async (req, res, next) => {
  try {
    const { count } = await prisma.teamPost.updateMany({
      where: { userId: req.user.id, opportunityId: req.params.id },
      data: { open: false }
    });
    if (!count) return res.status(404).json({ message: "You aren't looking for teammates here." });
    res.json({ open: false });
  } catch (error) {
    next(error);
  }
};

/**
 * @route   POST /api/team-posts/:id/requests
 * @desc    Ask to team up with the person behind a post. Body: { message }
 * @access  Private
 */
export const askToTeamUp = async (req, res, next) => {
  try {
    const message = text(req.body?.message);
    if (!message || message.length > MAX_MESSAGE) {
      return res.status(400).json({ message: `Write a short message, up to ${MAX_MESSAGE} characters.` });
    }

    const post = await prisma.teamPost.findFirst({
      where: { id: req.params.id, ...listedPost, opportunity: openHackathon() },
      select: { userId: true }
    });
    if (!post) return res.status(404).json({ message: "They're no longer looking for teammates." });
    if (post.userId === req.user.id) return res.status(400).json({ message: 'This is your own post.' });

    const pending = await prisma.teamRequest.count({ where: { userId: req.user.id, status: 'PENDING', ...visible } });
    if (pending >= MAX_PENDING) {
      return res.status(429).json({ message: `You have ${MAX_PENDING} team requests waiting. Withdraw one or wait for a reply.` });
    }

    const request = await prisma.teamRequest.create({
      data: { message, userId: req.user.id, teamPostId: req.params.id },
      select: { id: true, status: true }
    });
    await notify('TEAM_REQUEST', { to: post.userId, from: req.user.id, teamRequestId: request.id });
    res.status(201).json(request);
  } catch (error) {
    if (error.code === 'P2002') return res.status(409).json({ message: "You've already asked them." });
    next(error);
  }
};
