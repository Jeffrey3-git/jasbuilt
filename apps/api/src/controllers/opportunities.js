import { prisma } from '../prisma/client.js';
import { cleanUrl } from '../services/links.js';
import { lookingCount } from './teams.js';

const PAGE_SIZE = 20;
const REVIEW_SIZE = 50;
const MAX_PENDING = 5; // Per person, so nobody can flood the review list
const NO_DEADLINE_DAYS = 45;
const DAY = 24 * 60 * 60 * 1000;

const TYPES = ['INTERNSHIP', 'JOB', 'NATIONAL_SERVICE', 'HACKATHON', 'EVENT'];
const DATED_TYPES = ['HACKATHON', 'EVENT'];
const STATUSES = ['PENDING', 'PUBLISHED', 'REJECTED'];
const ANY_FIELD = 'Any field'; // Open to everyone, so it matches every field filter
const LIMITS = { title: 120, organization: 80, location: 60, description: 1000 };

const text = (value) => (typeof value === 'string' ? value.trim() : '');
const contains = (value) => ({ contains: value, mode: 'insensitive' });

// `id` breaks ties, so paging never repeats or skips one.
const SORTS = {
  newest: [{ createdAt: 'desc' }, { id: 'desc' }],
  closing: [{ expiresAt: 'asc' }, { id: 'asc' }]
};

/** End of a YYYY-MM-DD day in Ghana (UTC). Undefined when left out, null when invalid. */
const endOfDay = (value) => {
  const day = text(value);
  if (!day) return undefined;
  const date = new Date(`${day}T23:59:59.999Z`);
  // JavaScript can turn 31 February into 3 March; treat that as invalid
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(day) ? date : null;
};

/** Checks a submission. Returns { data } or { message } saying what to fix. */
const readSubmission = (body) => {
  const data = { type: body?.type };
  if (!TYPES.includes(data.type)) return { message: 'Choose what kind of opportunity this is.' };

  for (const [field, max] of Object.entries(LIMITS)) {
    data[field] = text(body[field]);
    if (!data[field] || data[field].length > max) {
      return { message: `Fill in the ${field}, up to ${max} characters.` };
    }
  }

  data.url = cleanUrl(text(body.url));
  if (!data.url) return { message: 'Add a full link that starts with https://' };

  data.field = text(body.field) || ANY_FIELD;
  if (data.field.length > 40) return { message: 'Choose a field from the list.' };

  const tags = Array.isArray(body.tags) ? body.tags.map(text).filter(Boolean) : [];
  data.tags = [...new Set(tags)];
  if (data.tags.length > 5 || data.tags.some((tag) => tag.length > 30)) return { message: 'Pick up to 5 technologies.' };

  const dated = DATED_TYPES.includes(data.type);
  data.deadline = endOfDay(body.deadline);
  data.eventDate = dated ? endOfDay(body.eventDate) : undefined;
  if (dated && data.eventDate === undefined) return { message: 'Add the date it takes place.' };

  const now = Date.now();
  if ([data.deadline, data.eventDate].some((date) => date === null || date < now)) {
    return { message: 'Dates must be valid and not in the past.' };
  }
  if (data.deadline > data.eventDate) return { message: "The deadline can't be after the event." };

  data.expiresAt = data.deadline ?? data.eventDate ?? new Date(now + NO_DEADLINE_DAYS * DAY);
  return { data };
};

/**
 * @route   GET /api/opportunities?type=&location=&field=&q=&sort=newest|closing&page=
 * @desc    Approved opportunities that are still open
 * @access  Public
 */
export const getOpportunities = async (req, res, next) => {
  try {
    const { type, sort } = req.query;
    const location = text(req.query.location);
    const field = text(req.query.field);
    const q = text(req.query.q);
    const page = Math.min(Math.max(Number.parseInt(req.query.page, 10) || 1, 1), 1000);

    const found = await prisma.opportunity.findMany({
      where: {
        status: 'PUBLISHED',
        expiresAt: { gte: new Date() },
        ...(TYPES.includes(type) && { type }),
        ...(location && { location }),
        ...(field && { field: { in: [field, ANY_FIELD] } }),
        ...(q && { OR: [{ title: contains(q) }, { organization: contains(q) }, { description: contains(q) }] })
      },
      orderBy: sort === 'closing' ? SORTS.closing : SORTS.newest,
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE + 1, // One extra tells us whether there is another page
      select: {
        id: true, title: true, organization: true, type: true, field: true, location: true, description: true,
        url: true, tags: true, deadline: true, eventDate: true, createdAt: true, _count: lookingCount
      }
    });

    const opportunities = found.slice(0, PAGE_SIZE).map(({ _count, ...item }) => ({ ...item, lookingForTeam: _count.teamPosts }));
    res.json({ opportunities, hasMore: found.length > PAGE_SIZE });
  } catch (error) {
    next(error);
  }
};

/**
 * @route   POST /api/opportunities
 * @desc    Suggest an opportunity. An admin's own goes live at once; the rest wait for review.
 * @access  Private
 */
export const createOpportunity = async (req, res, next) => {
  try {
    const { data, message } = readSubmission(req.body);
    if (message) return res.status(400).json({ message });

    const isAdmin = req.user.role === 'ADMIN';
    if (!isAdmin) {
      const waiting = await prisma.opportunity.count({ where: { submittedById: req.user.id, status: 'PENDING' } });
      if (waiting >= MAX_PENDING) {
        return res.status(429).json({ message: `You have ${waiting} waiting for review. Please try again once they're checked.` });
      }
    }

    const created = await prisma.opportunity.create({
      data: { ...data, submittedById: req.user.id, status: isAdmin ? 'PUBLISHED' : 'PENDING' }
    });
    res.status(201).json(created);
  } catch (error) {
    next(error);
  }
};

// GET /api/admin/opportunities?status=
export const getOpportunitiesForReview = async (req, res, next) => {
  try {
    const status = STATUSES.includes(req.query.status) ? req.query.status : 'PENDING';
    res.json(
      await prisma.opportunity.findMany({
        where: { status },
        orderBy: SORTS.newest,
        take: REVIEW_SIZE,
        include: { submittedBy: { select: { username: true } } }
      })
    );
  } catch (error) {
    next(error);
  }
};

// PATCH /api/admin/opportunities/:id — body: { status }
export const setOpportunityStatus = async (req, res, next) => {
  try {
    const { status } = req.body ?? {};
    if (!STATUSES.includes(status)) return res.status(400).json({ message: 'Choose a valid status.' });
    const { id } = req.params;
    const [updated] = await prisma.$transaction([
      prisma.opportunity.update({ where: { id }, data: { status } }),
      // Taking it down settles the open reports about it.
      ...(status === 'REJECTED'
        ? [
            prisma.report.updateMany({
              where: { opportunityId: id, status: 'OPEN' },
              data: { status: 'ACTIONED', resolvedAt: new Date() }
            })
          ]
        : [])
    ]);
    res.json(updated);
  } catch (error) {
    if (error.code === 'P2025') return res.status(404).json({ message: 'Opportunity not found.' });
    next(error);
  }
};
