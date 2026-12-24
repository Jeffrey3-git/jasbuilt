import { prisma } from '../prisma/client.js';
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
    res.json(await prisma.newsStory.update({ where: { id: req.params.id }, data: { status } }));
  } catch (error) {
    if (error.code === 'P2025') return res.status(404).json({ message: 'Story not found.' });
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
