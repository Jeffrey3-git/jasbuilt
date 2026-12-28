import { prisma } from '../prisma/client.js';
import { cleanUrl } from '../services/links.js';
import { collectNews } from '../services/news.js';

const PAGE_SIZE = 20;
const REVIEW_SIZE = 50;
const STATUSES = ['PENDING', 'PUBLISHED', 'SKIPPED'];
const newestFirst = [{ publishedAt: 'desc' }, { id: 'desc' }];

// GET /api/news?page= — stories an admin has published
export const getNews = async (req, res, next) => {
  try {
    const page = Math.min(Math.max(Number.parseInt(req.query.page, 10) || 1, 1), 1000);
    const stories = await prisma.newsStory.findMany({
      where: { status: 'PUBLISHED' },
      orderBy: newestFirst,
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE + 1, // One extra tells us whether there is another page
      select: { id: true, title: true, url: true, source: true, publishedAt: true }
    });
    res.json({ stories: stories.slice(0, PAGE_SIZE), hasMore: stories.length > PAGE_SIZE });
  } catch (error) {
    next(error);
  }
};

// GET /api/admin/news?status=
export const getNewsForReview = async (req, res, next) => {
  try {
    const status = STATUSES.includes(req.query.status) ? req.query.status : 'PENDING';
    res.json(await prisma.newsStory.findMany({ where: { status }, orderBy: newestFirst, take: REVIEW_SIZE }));
  } catch (error) {
    next(error);
  }
};

// PATCH /api/admin/news/:id — body: { status }
export const setNewsStatus = async (req, res, next) => {
  try {
    const { status } = req.body ?? {};
    if (!STATUSES.includes(status)) return res.status(400).json({ message: 'Choose a valid status.' });
    const skippedAt = status === 'SKIPPED' ? new Date() : null;
    res.json(await prisma.newsStory.update({ where: { id: req.params.id }, data: { status, skippedAt } }));
  } catch (error) {
    if (error.code === 'P2025') return res.status(404).json({ message: 'Story not found.' });
    next(error);
  }
};

// POST /api/admin/news — body: { title, url, source? }. An admin's own story goes live at once.
export const postNews = async (req, res, next) => {
  try {
    const text = (value) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '');
    const title = text(req.body?.title);
    const url = cleanUrl(text(req.body?.url));
    if (!title || title.length > 200) {
      return res.status(400).json({ message: 'Give the story a headline of up to 200 characters.' });
    }
    if (!url) return res.status(400).json({ message: 'Add a full link that starts with https://' });
    const source = text(req.body.source).slice(0, 60) || new URL(url).hostname.replace(/^www\./, '');

    const existing = await prisma.newsStory.findUnique({ where: { url } });
    if (existing?.status === 'PUBLISHED') {
      return res.status(409).json({ message: 'That link is already on the news page.' });
    }

    // The link may already be waiting for review or skipped; publish that one instead of a copy.
    const data = { title, source, status: 'PUBLISHED', publishedAt: new Date(), skippedAt: null };
    const story = await prisma.newsStory.upsert({ where: { url }, create: { url, ...data }, update: data });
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
