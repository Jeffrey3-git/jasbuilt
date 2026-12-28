import Parser from 'rss-parser';
import { prisma } from '../prisma/client.js';
import { cleanUrl } from './links.js';

export const FEEDS = [
  { source: 'Tech Labari', url: 'https://techlabari.com/feed/', isLocal: true },
  { source: 'MyJoyOnline', url: 'https://www.myjoyonline.com/tag/technology/feed/', isLocal: true },
  { source: 'TechCabal', url: 'https://techcabal.com/feed/' },
  { source: 'Disrupt Africa', url: 'https://disruptafrica.com/feed/' },
  { source: 'TechCrunch', url: 'https://techcrunch.com/feed/' },
  { source: 'GitHub Blog', url: 'https://github.blog/feed/' },
  { source: 'Hacker News', url: 'https://hnrss.org/frontpage?points=200' }
];

const HOUR = 60 * 60 * 1000;
const PER_FEED = 5;
const MAX_AGE = 3 * 24 * HOUR;
const LOCAL_MAX_AGE = 6 * 24 * HOUR; // Smaller sites post less often
const KEEP_SKIPPED = 7 * 24 * HOUR; // Must stay longer than both ages above, or skipped stories get collected again
const COLLECT_EVERY = 20 * HOUR; // A little under a day, so the time doesn't drift later

const parser = new Parser();

const readFeed = async ({ source, url, isLocal = false }) => {
  const response = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; RSS reader)' },
    signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const { items } = await parser.parseString(await response.text());

  const now = Date.now();
  const maxAge = isLocal ? LOCAL_MAX_AGE : MAX_AGE;
  return items
    .map((item) => ({
      source,
      isLocal,
      title: (item.title ?? '').replace(/\s+/g, ' ').trim().slice(0, 300),
      url: cleanUrl(item.link),
      publishedAt: new Date(item.isoDate ?? NaN)
    }))
    .filter((story) => story.title && story.url && now - story.publishedAt < maxAge && story.publishedAt <= now)
    .sort((a, b) => b.publishedAt - a.publishedAt)
    .slice(0, PER_FEED);
};

/** Saves new stories for review. One broken feed never stops the others. */
export const collectNews = async () => {
  const results = await Promise.allSettled(FEEDS.map(readFeed));
  const failed = FEEDS.filter((_, i) => results[i].status === 'rejected').map((feed) => feed.source);
  results.forEach((result, i) => {
    if (result.status === 'rejected') console.error(`[News] ${FEEDS[i].source}: ${result.reason.message}`);
  });

  const { count } = await prisma.newsStory.createMany({
    data: results.flatMap((result) => result.value ?? []),
    skipDuplicates: true
  });
  return { added: count, failed };
};

/** Collects only when the last batch is about a day old. */
export const collectNewsIfDue = async () => {
  const latest = await prisma.newsStory.findFirst({
    where: { submittedById: null, source: { in: FEEDS.map((feed) => feed.source) } }, // Only collected stories count
    orderBy: { createdAt: 'desc' },
    select: { createdAt: true }
  });
  if (latest && Date.now() - latest.createdAt < COLLECT_EVERY) return null;
  return collectNews();
};

/** Deletes stories that were skipped or taken down over a week ago. */
export const deleteSkippedNews = () =>
  prisma.newsStory.deleteMany({
    where: { status: 'SKIPPED', skippedAt: { lt: new Date(Date.now() - KEEP_SKIPPED) } }
  });

/**
 * The free server sleeps when nobody visits, so a fixed time of day would often
 * be missed. Checking on start and then hourly catches up whenever it's awake.
 */
export const scheduleNews = () => {
  const logError = (error) => console.error(`[News] ${error.message}`);
  const check = () => {
    collectNewsIfDue().catch(logError);
    deleteSkippedNews().catch(logError);
  };
  check();
  setInterval(check, HOUR).unref();
};
