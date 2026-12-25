import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import app from '../src/app.js';
import { prisma } from '../src/prisma/client.js';
import { resetDb, createTestUser } from './helpers.js';

const as = (user, method, path) => {
  const req = request(app)[method](path);
  return user ? req.set('Authorization', `Bearer ${jwt.sign({ id: user.id }, process.env.JWT_SECRET)}`) : req;
};
const valid = { title: 'How do you learn Prisma?', body: 'Docs or videos?', tags: ['Prisma'] };

describe('discussions', () => {
  let ama, kofi, admin;

  beforeEach(async () => {
    await resetDb(); // Threads and replies go with their users
    ({ user: ama } = await createTestUser({ username: 'ama' }));
    ({ user: kofi } = await createTestUser({ username: 'kofi' }));
    ({ user: admin } = await createTestUser({ username: 'boss' }));
    await prisma.user.update({ where: { id: admin.id }, data: { role: 'ADMIN' } });
  });
  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  const start = async (user = ama, body = {}) => {
    const res = await as(user, 'post', '/api/discussions').send({ ...valid, ...body });
    expect(res.status).toBe(201);
    return res.body;
  };
  const reply = (user, id, content = 'Read the docs') =>
    as(user, 'post', `/api/discussions/${id}/replies`).send({ content });
  const list = async (query = '') => (await request(app).get(`/api/discussions${query}`)).body;
  const titles = async (query) => (await list(query)).threads.map((t) => t.title);

  it('starts a thread, and rejects signed-out or invalid ones', async () => {
    const thread = await start(ama, { title: '  Trimmed  ', tags: ['Prisma', 'Prisma'] });
    expect(thread).toMatchObject({ title: 'Trimmed', tags: ['Prisma'], author: { username: 'ama' } });

    expect((await as(null, 'post', '/api/discussions').send(valid)).status).toBe(401);
    for (const bad of [
      { title: ' ' }, { title: 'x'.repeat(151) }, { body: '' }, { body: 'x'.repeat(5001) },
      { tags: [] }, { tags: 'Prisma' }, { tags: ['a', 'b', 'c', 'd'] }, { tags: [{}] },
    ]) {
      expect((await as(ama, 'post', '/api/discussions').send({ ...valid, ...bad })).status).toBe(400);
    }
  });

  it('lists by newest or latest reply, and filters by topic and search', async () => {
    const first = await start(ama, { title: 'First' });
    await start(kofi, { title: 'Second', body: 'About careers', tags: ['Career'] });
    await reply(kofi, first.id);

    expect(await titles('?sort=newest')).toEqual(['Second', 'First']);
    expect(await titles('?sort=active')).toEqual(['First', 'Second']);
    expect(await titles('?tag=Career')).toEqual(['Second']);
    expect(await titles('?q=CAREERS')).toEqual(['Second']);
    expect(await titles('?q=@ama')).toEqual(['First']);
  });

  it('pages without repeating threads', async () => {
    const createdAt = new Date();
    await prisma.thread.createMany({
      data: Array.from({ length: 25 }, (_, i) => ({ ...valid, title: `T${i}`, authorId: ama.id, createdAt })),
    });
    const one = await list('?page=1');
    const two = await list('?page=2');
    expect([one.threads.length, one.hasMore, two.threads.length, two.hasMore]).toEqual([20, true, 5, false]);
    expect(new Set([...one.threads, ...two.threads].map((t) => t.id)).size).toBe(25);
  });

  it('shows replies oldest first and never exposes private fields', async () => {
    const { id } = await start();
    await reply(kofi, id, 'one');
    await reply(ama, id, 'two');

    const res = await request(app).get(`/api/discussions/${id}`);
    expect(res.body.replies.map((r) => r.content)).toEqual(['one', 'two']);
    expect(res.body._count.replies).toBe(2);
    expect(JSON.stringify(res.body)).not.toMatch(/password|example\.com/);

    expect((await reply(null, id)).status).toBe(401);
    expect((await reply(kofi, id, '  ')).status).toBe(400);
    expect((await reply(kofi, id, 'x'.repeat(2001))).status).toBe(400);
    expect((await reply(kofi, 'missing')).status).toBe(404);
  });

  it('toggles one upvote per person and only tells you about your own', async () => {
    const { id } = await start();
    const vote = () => as(kofi, 'post', `/api/discussions/${id}/upvote`);
    const seenBy = async (user) => (await as(user, 'get', `/api/discussions/${id}`)).body;

    expect((await vote()).body).toEqual({ upvoted: true });
    expect((await seenBy(kofi)).upvotes).toHaveLength(1);
    expect((await seenBy(ama)).upvotes).toHaveLength(0);
    expect(await seenBy(null)).toMatchObject({ _count: { upvotes: 1 } });
    expect((await vote()).body).toEqual({ upvoted: false });
    expect((await seenBy(ama))._count.upvotes).toBe(0);
  });

  it('hides a thread from everyone but its author and admins, and restores it', async () => {
    const { id } = await start();
    const hide = (hidden) => as(admin, 'patch', `/api/admin/threads/${id}`).send({ hidden });
    const status = async (user) => (await as(user, 'get', `/api/discussions/${id}`)).status;

    expect((await hide(true)).status).toBe(200);
    expect(await titles()).toEqual([]);
    expect([await status(null), await status(kofi), await status(ama), await status(admin)]).toEqual([404, 404, 200, 200]);
    expect((await reply(kofi, id)).status).toBe(404);
    expect((await as(kofi, 'post', `/api/discussions/${id}/upvote`)).status).toBe(404);
    expect((await as(admin, 'get', '/api/admin/threads')).body[0].hiddenAt).toBeTruthy();

    await hide(false);
    expect(await titles()).toHaveLength(1);
  });

  it('hides a reply, lists it with hidden comments, and restores it', async () => {
    const { id } = await start();
    const { body: bad } = await reply(kofi, id, 'Rude words');
    const replies = async () => (await request(app).get(`/api/discussions/${id}`)).body;

    await as(admin, 'patch', `/api/admin/replies/${bad.id}`).send({ hidden: true });
    expect((await replies()).replies).toHaveLength(0);
    expect((await replies())._count.replies).toBe(0);
    expect((await as(admin, 'get', '/api/admin/comments?q=rude')).body).toMatchObject([{ id: bad.id, thread: { id } }]);

    await as(admin, 'patch', `/api/admin/replies/${bad.id}`).send({ hidden: false });
    expect((await replies()).replies).toHaveLength(1);
  });

  it('nests replies, only under a visible reply in the same thread', async () => {
    const { id } = await start();
    const { id: otherId } = await start(ama, { title: 'Other' });
    const answer = (parentId, threadId = id) =>
      as(kofi, 'post', `/api/discussions/${threadId}/replies`).send({ content: 'Agreed', parentId });
    const { body: first } = await reply(ama, id);
    expect(first.parentId).toBeNull();

    const res = await answer(first.id);
    expect([res.status, res.body.parentId]).toEqual([201, first.id]);
    expect((await answer(first.id, otherId)).status).toBe(404);
    for (const bad of ['missing', '', 5, { not: 'x' }]) expect((await answer(bad)).status).toBe(404);

    await as(admin, 'patch', `/api/admin/replies/${first.id}`).send({ hidden: true });
    expect((await answer(first.id)).status).toBe(404);
  });

  it('keeps only an empty placeholder for a hidden reply that has answers', async () => {
    const { id } = await start();
    const { body: bad } = await reply(kofi, id, 'Rude words');
    const { body: good } = await as(ama, 'post', `/api/discussions/${id}/replies`).send({ content: 'Be nice', parentId: bad.id });
    const hide = (replyId) => as(admin, 'patch', `/api/admin/replies/${replyId}`).send({ hidden: true });
    const seen = async () => (await request(app).get(`/api/discussions/${id}`)).body;

    await hide(bad.id);
    const thread = await seen();
    expect(thread.replies[0]).toEqual({ id: bad.id, parentId: null, removed: true });
    expect(thread.replies[1]).toMatchObject({ id: good.id, parentId: bad.id, content: 'Be nice' });
    expect(thread._count.replies).toBe(1);

    await hide(good.id);
    expect((await seen()).replies).toEqual([]);
  });

  it('sorts by most upvotes, then newest', async () => {
    const liked = await start(ama, { title: 'Liked' });
    await start(ama, { title: 'Older' });
    await start(ama, { title: 'Newer' });
    await as(kofi, 'post', `/api/discussions/${liked.id}/upvote`);
    expect(await titles('?sort=top')).toEqual(['Liked', 'Newer', 'Older']);
    expect(await titles('?sort=constructor')).toEqual(['Newer', 'Older', 'Liked']);
  });

  it('reports threads and replies, and closing one report leaves the others open', async () => {
    const { id: threadId } = await start();
    const { id: otherId } = await start(ama, { title: 'Other' });
    const { body: { id: replyId } } = await reply(ama, threadId);
    const report = (user, body) => as(user, 'post', '/api/reports').send({ reason: 'SPAM', ...body });

    expect((await report(kofi, { threadId })).status).toBe(201);
    expect((await report(kofi, { threadId })).status).toBe(409);
    expect((await report(kofi, { threadId: otherId })).status).toBe(201);
    expect((await report(kofi, { replyId })).status).toBe(201);
    expect((await report(ama, { replyId })).status).toBe(400);
    expect((await report(kofi, { replyId, threadId })).status).toBe(400);

    const open = async () => (await as(admin, 'get', '/api/admin/reports')).body;
    const first = (await open()).find((r) => r.thread?.id === threadId);
    await as(admin, 'post', `/api/admin/reports/${first.id}/dismiss`);
    expect((await open()).map((r) => r.thread?.id ?? r.reply.id).sort()).toEqual([otherId, replyId].sort());

    await as(admin, 'patch', `/api/admin/replies/${replyId}`).send({ hidden: true });
    expect(await open()).toHaveLength(1);
  });
});
