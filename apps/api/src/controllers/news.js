import { prisma } from '../prisma/client.js';
import { cleanUrl } from '../services/links.js';
import { collectNews } from '../services/news.js';

const PAGE_SIZE = 20;
const REVIEW_SIZE = 50;
const MAX_WAITING = 5; // Suggestions one person can have waiting for review
const STATUSES = ['PENDING', 'PUBLISHED', 'SKIPPED'];
const newestFirst = [{ publishedAt: 'desc' }, { id: 'desc' }];

/** Checks a story someone typed in. Returns { data } or { message }. */
const readStory = (body) => {
  const text = (value) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '');
  const title = text(body?.title);
  const url = cleanUrl(text(body?.url));
  if (!title || title.length > 200) return { message: 'Give the story a headline of up to 200 characters.' };
  if (!url) return { message: 'Add a full link that starts with https://' };
  const source = text(body.source).slice(0, 60) || new URL(url).hostname.replace(/^www\./, '');
  return { data: { title, url, source, isLocal: body.isLocal === true } };
};

// GET /api/news?page=&local=1 — stories an admin has published
export const getNews = async (req, res, next) => {
  try {
    const page = Math.min(Math.max(Number.parseInt(req.query.page, 10) || 1, 1), 1000);
    const stories = await prisma.newsStory.findMany({
      where: { status: 'PUBLISHED', ...(req.query.local === '1' && { isLocal: true }) },
      orderBy: newestFirst,
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE + 1, // One extra tells us whether there is another page
      select: { id: true, title: true, url: true, source: true, isLocal: true, publishedAt: true }
    });
    res.json({ stories: stories.slice(0, PAGE_SIZE), hasMore: stories.length > PAGE_SIZE });
  } catch (error) {
    next(error);
  }
};

// POST /api/news — body: { title, url, source?, isLocal? }. Waits for an admin, unless an admin sends it.
export const suggestNews = async (req, res, next) => {
  try {
    const { data, message } = readStory(req.body);
    if (message) return res.status(400).json({ message });

    const isAdmin = req.user.role === 'ADMIN';
    if (!isAdmin) {
      const waiting = await prisma.newsStory.count({ where: { submittedById: req.user.id, status: 'PENDING' } });
      if (waiting >= MAX_WAITING) {
        return res.status(429).json({ message: `You have ${waiting} stories waiting for review. Please try again once they're checked.` });
      }
    }

    const { status } = await prisma.newsStory.create({
      data: { ...data, publishedAt: new Date(), submittedById: req.user.id, status: isAdmin ? 'PUBLISHED' : 'PENDING' }
    });
    res.status(201).json({ status });
  } catch (error) {
    if (error.code === 'P2002') return res.status(409).json({ message: 'We already have that story. Thanks anyway!' });
    next(error);
  }
};

// GET /api/admin/news?status=
export const getNewsForReview = async (req, res, next) => {
  try {
    const status = STATUSES.includes(req.query.status) ? req.query.status : 'PENDING';
    res.json(
      await prisma.newsStory.findMany({
        where: { status },
        orderBy: newestFirst,
        take: REVIEW_SIZE,
        include: { submittedBy: { select: { username: true } } }
      })
    );
  } catch (error) {
    next(error);
  }
};

// PATCH /api/admin/news/:id — body: { status } or { isLocal }
export const updateNews = async (req, res, next) => {
  try {
    const { status, isLocal } = req.body ?? {};
    if (typeof isLocal === 'boolean') {
      return res.json(await prisma.newsStory.update({ where: { id: req.params.id }, data: { isLocal } }));
    }
    if (!STATUSES.includes(status)) return res.status(400).json({ message: 'Choose a valid status.' });
    const skippedAt = status === 'SKIPPED' ? new Date() : null;
    res.json(await prisma.newsStory.update({ where: { id: req.params.id }, data: { status, skippedAt } }));
  } catch (error) {
    if (error.code === 'P2025') return res.status(404).json({ message: 'Story not found.' });
    next(error);
  }
};

// POST /api/admin/news — body: { title, url, source?, isLocal? }. An admin's own story goes live at once.
export const postNews = async (req, res, next) => {
  try {
    const { data: input, message } = readStory(req.body);
    if (message) return res.status(400).json({ message });
    const { url } = input;

    const existing = await prisma.newsStory.findUnique({ where: { url } });
    if (existing?.status === 'PUBLISHED') {
      return res.status(409).json({ message: 'That link is already on the news page.' });
    }

    // The link may already be waiting for review or skipped; publish that one instead of a copy.
    const data = { ...input, status: 'PUBLISHED', publishedAt: new Date(), skippedAt: null };
    const story = await prisma.newsStory.upsert({ where: { url }, create: { ...data, submittedById: req.user.id }, update: data });
    res.status(201).json(story);
  } catch (error) {
    next(error);
  }
};

// POST /api/admin/news/fetch — collect now instead of waiting for the daily run
export const fetchNews = async (req, res, next) => {
  try {
    res.json(await collectNews());
  } catch (error) {
    next(error);
  }
};
