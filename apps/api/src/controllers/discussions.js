import { prisma } from '../prisma/client.js';
import { notify } from '../services/notify.js';
import { viewerUpvote } from '../prisma/viewerUpvote.js';
import { isHiddenFrom, threadCounts, visible } from '../prisma/visibility.js';

const PAGE_SIZE = 20;
const MAX_TITLE = 150;
const MAX_BODY = 5000;
const MAX_REPLY = 2000;
const MAX_TAGS = 3;

const authorSelect = { select: { username: true, name: true, school: true, avatarUrl: true } };
const text = (value) => (typeof value === 'string' ? value.trim() : '');
const contains = (value) => ({ contains: value, mode: 'insensitive' });

// `id` breaks ties, so paging never repeats or skips a thread.
const SORTS = {
  newest: [{ createdAt: 'desc' }, { id: 'desc' }],
  active: [{ lastActivityAt: 'desc' }, { id: 'desc' }],
  top: [{ upvotes: { _count: 'desc' } }, { createdAt: 'desc' }, { id: 'desc' }]
};

/**
 * @route   GET /api/discussions?sort=newest|active|top&tag=&q=&page=
 * @desc    One page of threads
 * @access  Public
 */
export const getThreads = async (req, res, next) => {
  try {
    const tag = text(req.query.tag);
    const q = text(req.query.q);
    const page = Math.min(Math.max(Number.parseInt(req.query.page, 10) || 1, 1), 1000);

    const threads = await prisma.thread.findMany({
      where: {
        ...visible,
        ...(tag && { tags: { has: tag } }),
        ...(q && {
          OR: [{ title: contains(q) }, { body: contains(q) }, { author: { username: contains(q.replace(/^@/, '')) } }]
        })
      },
      orderBy: Object.hasOwn(SORTS, req.query.sort) ? SORTS[req.query.sort] : SORTS.newest,
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE + 1, // One extra tells us whether there is another page
      include: { author: authorSelect, _count: threadCounts, ...viewerUpvote(req.viewerId) }
    });

    res.json({ threads: threads.slice(0, PAGE_SIZE), hasMore: threads.length > PAGE_SIZE });
  } catch (error) {
    next(error);
  }
};

const replySelect = { id: true, parentId: true, content: true, createdAt: true, user: authorSelect };

/** Drops hidden replies, leaving an empty placeholder where someone answered one. Expects oldest first. */
const withoutHidden = (replies) => {
  const answered = new Set();
  return replies
    .reduceRight((kept, { hiddenAt, ...reply }) => {
      if (hiddenAt && !answered.has(reply.id)) return kept;
      if (reply.parentId) answered.add(reply.parentId);
      kept.push(hiddenAt ? { id: reply.id, parentId: reply.parentId, removed: true } : reply);
      return kept;
    }, [])
    .reverse();
};

/**
 * @route   GET /api/discussions/:id
 * @desc    One thread with its replies, oldest first
 * @access  Public
 */
export const getThread = async (req, res, next) => {
  try {
    const thread = await prisma.thread.findUnique({
      where: { id: req.params.id },
      include: {
        author: authorSelect,
        replies: {
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          select: { ...replySelect, hiddenAt: true }
        },
        _count: threadCounts,
        ...viewerUpvote(req.viewerId)
      }
    });

    if (!thread || (await isHiddenFrom(thread, req.viewerId))) {
      return res.status(404).json({ message: 'Discussion not found.' });
    }
    res.json({ ...thread, replies: withoutHidden(thread.replies) });
  } catch (error) {
    next(error);
  }
};

/**
 * @route   POST /api/discussions
 * @access  Private
 */
export const createThread = async (req, res, next) => {
  try {
    const title = text(req.body?.title);
    const body = text(req.body?.body);
    const tags = Array.isArray(req.body?.tags) ? [...new Set(req.body.tags.map(text))] : [];

    if (!title || title.length > MAX_TITLE) {
      return res.status(400).json({ message: `Add a title of up to ${MAX_TITLE} characters.` });
    }
    if (!body || body.length > MAX_BODY) {
      return res.status(400).json({ message: `Add some details, up to ${MAX_BODY} characters.` });
    }
    if (tags.length < 1 || tags.length > MAX_TAGS || tags.some((tag) => !tag || tag.length > 30)) {
      return res.status(400).json({ message: `Pick 1 to ${MAX_TAGS} topics.` });
    }

    const thread = await prisma.thread.create({
      data: { title, body, tags, authorId: req.user.id },
      include: { author: authorSelect, _count: threadCounts }
    });
    res.status(201).json(thread);
  } catch (error) {
    next(error);
  }
};

const findVisibleThread = (id) => prisma.thread.findFirst({ where: { id, ...visible }, select: { authorId: true } });

/**
 * @route   POST /api/discussions/:id/replies
 * @desc    Replies to the thread, or to another reply in it when `parentId` is given
 * @access  Private
 */
export const createReply = async (req, res, next) => {
  try {
    const threadId = req.params.id;
    const content = text(req.body?.content);
    if (!content || content.length > MAX_REPLY) {
      return res.status(400).json({ message: `Write a reply of up to ${MAX_REPLY} characters.` });
    }
    const thread = await findVisibleThread(threadId);
    if (!thread) return res.status(404).json({ message: 'Discussion not found.' });

    const parentId = req.body?.parentId ?? null;
    const parent =
      typeof parentId === 'string' &&
      (await prisma.reply.findFirst({ where: { id: parentId, threadId, ...visible }, select: { userId: true } }));
    if (parentId !== null && !parent) {
      return res.status(404).json({ message: 'The reply you are answering was removed.' });
    }

    const [reply] = await prisma.$transaction([
      prisma.reply.create({
        data: { content, threadId, parentId, userId: req.user.id },
        select: replySelect
      }),
      prisma.thread.update({ where: { id: threadId }, data: { lastActivityAt: new Date() } })
    ]);
    // The thread's author and whoever is being answered, once each
    for (const to of new Set([thread.authorId, parent ? parent.userId : thread.authorId])) {
      await notify('REPLY', { to, from: req.user.id, replyId: reply.id });
    }
    res.status(201).json(reply);
  } catch (error) {
    next(error);
  }
};

/**
 * @route   POST /api/discussions/:id/upvote
 * @desc    Adds your upvote, or removes it if it's already there
 * @access  Private
 */
export const toggleThreadUpvote = async (req, res, next) => {
  try {
    const vote = { userId: req.user.id, threadId: req.params.id };
    if (!(await findVisibleThread(vote.threadId))) return res.status(404).json({ message: 'Discussion not found.' });

    const { count } = await prisma.threadUpvote.deleteMany({ where: vote });
    if (count) return res.json({ upvoted: false });

    await prisma.threadUpvote.create({ data: vote });
    res.status(201).json({ upvoted: true });
  } catch (error) {
    // A double click got there first; the vote is in place either way.
    if (error.code === 'P2002') return res.json({ upvoted: true });
    next(error);
  }
};
