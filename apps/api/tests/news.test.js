import { describe, it, expect, beforeEach, afterEach, afterAll, vi } from 'vitest';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import app from '../src/app.js';
import { prisma } from '../src/prisma/client.js';
import { collectNews, collectNewsIfDue, deleteSkippedNews, FEEDS } from '../src/services/news.js';
import { resetDb, createTestUser } from './helpers.js';

const hoursAgo = (h) => new Date(Date.now() - h * 60 * 60 * 1000);
const item = (title, link, date = hoursAgo(1)) =>
  `<item><title><![CDATA[${title}]]></title><link>${link.replaceAll('&', '&amp;')}</link><pubDate>${date.toUTCString()}</pubDate></item>`;
const rss = (...items) => `<rss version="2.0"><channel><title>Feed</title>${items.join('')}</channel></rss>`;

// Each feed answers with its own XML; any feed not listed is empty.
const serve = (feeds) =>
  vi.stubGlobal('fetch', vi.fn(async (url) => {
    const { source } = FEEDS.find((feed) => feed.url === url);
    if (feeds[source] === 'down') return new Response('', { status: 503 });
    return new Response(feeds[source] ?? rss());
  }));
const saved = async () => (await prisma.newsStory.findMany({ orderBy: { title: 'asc' } })).map((s) => s.title);

const visible = async () => (await request(app).get('/api/news')).body.stories.map((s) => s.title);
const signInAdmin = async () => {
  const { user } = await createTestUser();
  await prisma.user.update({ where: { id: user.id }, data: { role: 'ADMIN' } });
  const token = jwt.sign({ id: user.id }, process.env.JWT_SECRET);
  return (method, path) => request(app)[method](`/api/admin/news${path}`).set('Authorization', `Bearer ${token}`);
};

describe('tech news', () => {
  beforeEach(async () => {
    await resetDb();
    await prisma.newsStory.deleteMany();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  afterAll(async () => {
    await prisma.newsStory.deleteMany();
    await resetDb();
    await prisma.$disconnect();
  });

  it('saves new stories for review and skips ones it already has', async () => {
    serve({
      TechCabal: rss(item('A', 'https://t.co/a?id=1&utm_source=rss#top')),
      TechCrunch: rss(item('A again', 'https://t.co/a?id=1'), item('B', 'https://t.co/b')),
    });
    expect(await collectNews()).toEqual({ added: 2, failed: [] });
    expect(await collectNews()).toEqual({ added: 0, failed: [] });

    const [first] = await prisma.newsStory.findMany({ where: { title: 'A' } });
    expect(first).toMatchObject({ url: 'https://t.co/a?id=1', source: 'TechCabal', status: 'PENDING' });
  });

  it('ignores old stories and unsafe links, and takes at most five per feed', async () => {
    serve({
      TechCabal: rss(
        item('Old', 'https://t.co/old', hoursAgo(80)),
        item('Script', 'javascript:alert(1)'),
        item('Fresh', 'https://t.co/fresh')
      ),
      TechCrunch: rss(...[1, 2, 3, 4, 5, 6, 7].map((h) => item(`N${h}`, `https://t.co/${h}`, hoursAgo(h)))),
    });
    await collectNews();
    expect(await saved()).toEqual(['Fresh', 'N1', 'N2', 'N3', 'N4', 'N5']);
  });

  it('carries on when a feed is down or broken', async () => {
    serve({ TechCabal: 'down', TechCrunch: '<nonsense', 'GitHub Blog': rss(item('Works', 'https://t.co/w')) });
    expect(await collectNews()).toEqual({ added: 1, failed: ['TechCabal', 'TechCrunch'] });
  });

  it('runs about once a day', async () => {
    serve({ TechCabal: rss(item('A', 'https://t.co/a')) });
    expect(await collectNewsIfDue()).toMatchObject({ added: 1 });
    expect(await collectNewsIfDue()).toBeNull();

    await prisma.newsStory.updateMany({ data: { createdAt: hoursAgo(21) } });
    expect(await collectNewsIfDue()).toMatchObject({ added: 0 });
  });

  it('shows only what an admin publishes', async () => {
    const admin = await signInAdmin();

    serve({ TechCabal: rss(item('A', 'https://t.co/a'), item('B', 'https://t.co/b', hoursAgo(2))) });
    expect((await admin('post', '/fetch')).body.added).toBe(2);
    expect(await visible()).toEqual([]);

    const { body: [a, b] } = await admin('get', '');
    await admin('patch', `/${a.id}`).send({ status: 'PUBLISHED' });
    await admin('patch', `/${b.id}`).send({ status: 'SKIPPED' });
    expect(await visible()).toEqual(['A']);
    expect((await admin('get', '')).body).toHaveLength(0);
    expect((await admin('get', '?status=PUBLISHED')).body).toHaveLength(1);

    await admin('patch', `/${a.id}`).send({ status: 'PENDING' });
    expect(await visible()).toEqual([]);
    expect((await admin('patch', `/${a.id}`).send({ status: 'NOPE' })).status).toBe(400);
    expect((await admin('patch', '/missing').send({ status: 'PUBLISHED' })).status).toBe(404);
  });
  it('deletes skipped stories after a week and leaves the rest', async () => {
    const admin = await signInAdmin();
    const old = hoursAgo(24 * 30);
    await prisma.newsStory.createMany({
      data: ['Skipped', 'Restored', 'Published', 'Waiting'].map((title) => ({
        title, url: `https://t.co/${title}`, source: 'TechCabal', publishedAt: old, createdAt: old,
        status: title === 'Published' ? 'PUBLISHED' : 'PENDING'
      }))
    });
    const setStatus = async (title, status) => {
      const { id } = await prisma.newsStory.findFirst({ where: { title } });
      await admin('patch', `/${id}`).send({ status });
    };
    await setStatus('Skipped', 'SKIPPED');
    await setStatus('Restored', 'SKIPPED');

    // The week starts when it's skipped, however old the story is
    expect((await deleteSkippedNews()).count).toBe(0);

    await prisma.newsStory.updateMany({ where: { status: 'SKIPPED' }, data: { skippedAt: hoursAgo(24 * 7 + 1) } });
    await setStatus('Restored', 'PUBLISHED');
    expect((await deleteSkippedNews()).count).toBe(1);
    expect(await saved()).toEqual(['Published', 'Restored', 'Waiting']);
  });
  it('marks stories from Ghanaian sources and filters by them', async () => {
    serve({ 'Tech Labari': rss(item('Local', 'https://t.co/l', hoursAgo(120)), item('Old', 'https://t.co/o', hoursAgo(150))), TechCrunch: rss(item('World', 'https://t.co/w')) });
    await collectNews();
    await prisma.newsStory.updateMany({ data: { status: 'PUBLISHED' } });
    const local = async () => (await request(app).get('/api/news?local=1')).body.stories.map((s) => s.title);
    expect(await local()).toEqual(['Local']);
    expect(await visible()).toHaveLength(2);

    const admin = await signInAdmin();
    const { id } = await prisma.newsStory.findFirst({ where: { title: 'World' } });
    await admin('patch', `/${id}`).send({ isLocal: true });
    expect((await local()).sort()).toEqual(['Local', 'World']);
  });
  it('holds suggested stories for review and limits how many can wait', async () => {
    const { user } = await createTestUser();
    const token = jwt.sign({ id: user.id }, process.env.JWT_SECRET);
    const suggest = (body) => request(app).post('/api/news').set('Authorization', `Bearer ${token}`).send(body);

    expect((await request(app).post('/api/news').send({})).status).toBe(401);
    expect((await suggest({ title: 'Bad', url: 'javascript:alert(1)' })).status).toBe(400);

    // Naming a real feed as the source must not hold back the daily collection
    const story = { title: 'Campus hack', url: 'https://t.co/1', source: 'TechCabal', isLocal: true, status: 'PUBLISHED' };
    expect((await suggest(story)).body).toEqual({ status: 'PENDING' });
    expect(await visible()).toEqual([]);
    expect((await suggest(story)).status).toBe(409);
    serve({});
    expect(await collectNewsIfDue()).not.toBeNull();

    const admin = await signInAdmin();
    const { body } = await admin('get', '');
    expect(body[0]).toMatchObject({ title: 'Campus hack', isLocal: true, submittedBy: { username: user.username } });

    for (let i = 2; i <= 5; i++) expect((await suggest({ title: 'More', url: `https://t.co/${i}` })).status).toBe(201);
    expect((await suggest({ title: 'More', url: 'https://t.co/6' })).status).toBe(429);
  });
  it('lets an admin post a story, which goes live at once', async () => {
    const admin = await signInAdmin();
    const post = (body) => admin('post', '').send(body);

    const created = await post({ title: ' My  story ', url: 'https://www.example.com/a?utm_source=x' });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ title: 'My story', url: 'https://www.example.com/a', source: 'example.com' });
    expect(await visible()).toEqual(['My story']);

    expect((await post({ title: 'Again', url: 'https://www.example.com/a' })).status).toBe(409);
    expect((await post({ title: 'Bad', url: 'javascript:alert(1)' })).status).toBe(400);
    expect((await post({ title: ' ', url: 'https://t.co/x' })).status).toBe(400);

    // Posting by hand doesn't hold back the daily collection
    serve({ TechCabal: rss(item('A', 'https://t.co/a')) });
    expect(await collectNewsIfDue()).toMatchObject({ added: 1 });

    // A link that is waiting for review is published, not copied
    expect((await post({ title: 'Better headline', url: 'https://t.co/a', source: 'TechCabal' })).status).toBe(201);
    expect(await prisma.newsStory.count()).toBe(2);
    expect(await visible()).toEqual(['Better headline', 'My story']);
  });
});
