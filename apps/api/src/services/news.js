import Parser from 'rss-parser';
import { prisma } from '../prisma/client.js';

export const FEEDS = [
  { source: 'TechCabal', url: 'https://techcabal.com/feed/' },
  { source: 'Disrupt Africa', url: 'https://disruptafrica.com/feed/' },
  { source: 'TechCrunch', url: 'https://techcrunch.com/feed/' },
  { source: 'GitHub Blog', url: 'https://github.blog/feed/' },
  { source: 'Hacker News', url: 'https://hnrss.org/frontpage?points=200' }
];

const HOUR = 60 * 60 * 1000;
const PER_FEED = 5;
const MAX_AGE = 3 * 24 * HOUR;
const COLLECT_EVERY = 20 * HOUR; // A little under a day, so the time doesn't drift later

const parser = new Parser();

/** One address per story: drops tracking parameters. Null unless it's a normal web link. */
export const cleanUrl = (link) => {
  try {
    const url = new URL(link);
    if (!['http:', 'https:'].includes(url.protocol)) return null;
    url.hash = '';
    for (const key of [...url.searchParams.keys()]) if (key.startsWith('utm_')) url.searchParams.delete(key);
    return url.href;
  } catch {
    return null;
  }
};

const readFeed = async ({ source, url }) => {
  const response = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; RSS reader)' },
    signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const { items } = await parser.parseString(await response.text());

  const now = Date.now();
  return items
    .map((item) => ({
      source,
      title: (item.title ?? '').replace(/\s+/g, ' ').trim().slice(0, 300),
      url: cleanUrl(item.link),
      publishedAt: new Date(item.isoDate ?? NaN)
    }))
    .filter((story) => story.title && story.url && now - story.publishedAt < MAX_AGE && story.publishedAt <= now)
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
    where: { source: { in: FEEDS.map((feed) => feed.source) } }, // Stories admins post don't count
    orderBy: { createdAt: 'desc' },
    select: { createdAt: true }
  });
  if (latest && Date.now() - latest.createdAt < COLLECT_EVERY) return null;
  return collectNews();
};

/**
 * The free server sleeps when nobody visits, so a fixed time of day would often
 * be missed. Checking on start and then hourly catches up whenever it's awake.
 */
export const scheduleNews = () => {
  const check = () => collectNewsIfDue().catch((error) => console.error(`[News] ${error.message}`));
  check();
  setInterval(check, HOUR).unref();
};
