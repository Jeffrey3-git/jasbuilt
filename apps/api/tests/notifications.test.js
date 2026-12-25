import { describe, it, expect, beforeEach, afterAll, vi } from 'vitest';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import app from '../src/app.js';
import { prisma } from '../src/prisma/client.js';
import { resetDb, createTestProject, createTestUser } from './helpers.js';

let owner, other, project, thread;
const as = (user, method, path, body) => {
  const req = request(app)[method](path);
  if (user) req.set('Authorization', `Bearer ${jwt.sign({ id: user.id }, process.env.JWT_SECRET)}`);
  return req.send(body);
};
const comment = (user) => as(user, 'post', `/api/projects/${project.id}/comments`, { content: 'Nice' });
const reply = (user) => as(user, 'post', `/api/discussions/${thread.id}/replies`, { content: 'Try this' });
const offer = (user) => as(user, 'post', `/api/projects/${project.id}/requests`, { role: 'Tester', message: 'Hi' });
const list = async (user) => (await as(user, 'get', '/api/notifications')).body;
const unread = async (user) => (await as(user, 'get', '/api/notifications/unread')).body.unread;

describe('notifications', () => {
  beforeEach(async () => {
    await resetDb();
    ({ user: owner } = await createTestUser({ email: 'owner@example.com' }));
    ({ user: other } = await createTestUser({ email: 'other@example.com' }));
    project = await createTestProject(owner.id);
    await prisma.project.update({ where: { id: project.id }, data: { lookingFor: ['Tester'] } });
    thread = await prisma.thread.create({ data: { title: 'Why?', body: 'Because', tags: ['General'], authorId: owner.id } });
  });
  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  it('tells the owner about comments, replies and offers, and the helper about an acceptance', async () => {
    await comment(other);
    await reply(other);
    const { id } = (await offer(other)).body;

    const items = await list(owner);
    expect(items.map((item) => item.type)).toEqual(['REQUEST', 'REPLY', 'COMMENT']);
    expect(items[0]).toMatchObject({ isNew: true, role: 'Tester', project: { title: 'Test Project' }, actor: { username: other.username } });
    expect(items[1].thread.title).toBe('Why?');
    expect(items[2].project.id).toBe(project.id);
    expect(JSON.stringify(items)).not.toContain('@example.com');

    expect(await list(other)).toEqual([]);
    await as(owner, 'patch', `/api/requests/${id}`, { status: 'ACCEPTED' });
    expect((await list(other)).map((item) => item.type)).toEqual(['REQUEST_ACCEPTED']);
  });

  it('tells the person being answered, and nobody twice', async () => {
    const { user: third } = await createTestUser({ email: 'third@example.com' });
    const answer = (user, parentId) =>
      as(user, 'post', `/api/discussions/${thread.id}/replies`, { content: 'Yes', parentId });
    const { id: fromOther } = (await reply(other)).body;
    const { id: fromOwner } = (await answer(owner, fromOther)).body;
    expect((await list(other)).map((item) => item.toMyReply)).toEqual([true]);

    await answer(third, fromOther);
    expect(await unread(other)).toBe(2);
    await answer(third, fromOwner);
    expect((await list(owner)).map((item) => item.toMyReply)).toEqual([true, false, false]);
  });

  it('lets only the owner mark feedback as helpful, and tells its writer once', async () => {
    const { id } = (await comment(other)).body;
    const { id: own } = (await comment(owner)).body;
    const mark = (user, helpful, commentId = id) => as(user, 'patch', `/api/comments/${commentId}/helpful`, { helpful });

    expect((await mark(null, true)).status).toBe(401);
    expect((await mark(other, true)).status).toBe(403);
    expect((await mark(owner, 'yes')).status).toBe(400);
    expect((await mark(owner, true, own)).status).toBe(400);
    expect((await mark(owner, true, 'missing')).status).toBe(404);
    expect(await list(other)).toEqual([]);

    expect((await mark(owner, true)).body).toEqual({ helpful: true });
    await mark(owner, true);
    expect((await list(other)).map((item) => [item.type, item.project.id])).toEqual([['HELPFUL', project.id]]);
    const { comments } = (await as(null, 'get', `/api/projects/${project.id}`)).body;
    expect(comments.map((c) => Boolean(c.helpfulAt))).toEqual([false, true]);

    await mark(owner, false);
    expect(await list(other)).toEqual([]);
    await prisma.comment.update({ where: { id }, data: { hiddenAt: new Date() } });
    expect((await mark(owner, true)).status).toBe(404);
  });

  it('stays quiet about your own actions and a declined offer', async () => {
    await comment(owner);
    await reply(owner);
    expect(await unread(owner)).toBe(0);
    const { id } = (await offer(other)).body;
    await as(owner, 'patch', `/api/requests/${id}`, { status: 'DECLINED' });
    expect(await unread(other)).toBe(0);
  });

  it('marks only mine as read, and only those I was shown', async () => {
    expect((await as(null, 'get', '/api/notifications')).status).toBe(401);
    await comment(other);
    const [{ createdAt }] = await list(owner);
    await new Promise((resolve) => setTimeout(resolve, 20));
    await reply(other);
    expect(await unread(owner)).toBe(2);

    await as(other, 'post', '/api/notifications/read', { upTo: new Date(Date.now() + 1000).toISOString() });
    expect(await unread(owner)).toBe(2);
    expect((await as(owner, 'post', '/api/notifications/read', { upTo: { a: 1 } })).status).toBe(400);
    expect((await as(owner, 'post', '/api/notifications/read', { upTo: createdAt })).status).toBe(204);
    expect(await unread(owner)).toBe(1);
    expect((await list(owner)).map((item) => item.isNew)).toEqual([true, false]);
  });

  it('leaves out hidden content, suspended people and withdrawn offers', async () => {
    const { id: commentId } = (await comment(other)).body;
    await reply(other);
    const { id } = (await offer(other)).body;
    expect(await unread(owner)).toBe(3);

    await prisma.comment.update({ where: { id: commentId }, data: { hiddenAt: new Date() } });
    expect(await unread(owner)).toBe(2);
    await as(other, 'delete', `/api/requests/${id}`);
    expect((await list(owner)).map((item) => item.type)).toEqual(['REPLY']);
    await prisma.user.update({ where: { id: other.id }, data: { suspendedAt: new Date() } });
    expect(await list(owner)).toEqual([]);
  });

  it('still posts the comment when the notification fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(prisma.notification, 'create').mockRejectedValueOnce(new Error('down'));
    expect((await comment(other)).status).toBe(201);
    vi.restoreAllMocks();
  });
});
