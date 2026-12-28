import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import app from '../src/app.js';
import { prisma } from '../src/prisma/client.js';
import { resetDb, createTestProject, createTestUser } from './helpers.js';

let owner, helper, stranger, project;
const as = (user, method, path, body) => {
  const req = request(app)[method](path);
  if (user) req.set('Authorization', `Bearer ${jwt.sign({ id: user.id }, process.env.JWT_SECRET)}`);
  return req.send(body);
};
const offer = (user, body = {}) =>
  as(user, 'post', `/api/projects/${project.id}/requests`, { role: 'Tester', message: 'I can help.', ...body });
const answer = (user, id, status) => as(user, 'patch', `/api/requests/${id}`, { status });
const list = async (user) => (await as(user, 'get', '/api/requests')).body;

describe('offering to help with a project', () => {
  beforeEach(async () => {
    await resetDb();
    ({ user: owner } = await createTestUser({ email: 'owner@example.com' }));
    ({ user: helper } = await createTestUser({ email: 'helper@example.com' }));
    ({ user: stranger } = await createTestUser());
    project = await createTestProject(owner.id);
    await prisma.project.update({ where: { id: project.id }, data: { lookingFor: ['Tester', 'Mentor'] } });
  });
  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  it('checks who is asking and what they send', async () => {
    expect((await offer(null)).status).toBe(401);
    expect((await offer(owner)).status).toBe(400);
    for (const bad of [{ role: 'Backend developer' }, { role: { a: 1 } }, { message: ' ' }, { message: 'a'.repeat(1001) }]) {
      expect((await offer(helper, bad)).status).toBe(400);
    }
    expect((await offer(helper)).status).toBe(201);
    expect((await offer(helper)).status).toBe(409);

    await prisma.project.update({ where: { id: project.id }, data: { hiddenAt: new Date() } });
    expect((await offer(stranger)).status).toBe(404);
  });

  it('keeps the request between the two people and shares emails only after accepting', async () => {
    const { id } = (await offer(helper)).body;

    const before = { owner: await list(owner), helper: await list(helper), stranger: await list(stranger) };
    expect(before.owner.received[0]).toMatchObject({ message: 'I can help.', role: 'Tester', user: { username: helper.username } });
    expect(before.helper.sent[0].project.author.username).toBe(owner.username);
    expect(before.stranger).toEqual({ received: [], sent: [], teamReceived: [], teamSent: [] });
    expect(JSON.stringify(before)).not.toContain('@example.com');

    expect((await answer(helper, id, 'ACCEPTED')).status).toBe(404);
    expect((await answer(stranger, id, 'ACCEPTED')).status).toBe(404);
    expect((await answer(owner, id, 'PENDING')).status).toBe(400);
    expect((await answer(owner, id, 'ACCEPTED')).body).toMatchObject({ status: 'ACCEPTED', user: { email: 'helper@example.com' } });

    expect((await list(owner)).received[0].user.email).toBe('helper@example.com');
    expect((await list(helper)).sent[0].project.author.email).toBe('owner@example.com');
    expect((await answer(owner, id, 'DECLINED')).status).toBe(404);
  });

  it('lets the owner change a decline, without sharing emails until then', async () => {
    const { id } = (await offer(helper)).body;
    const declined = await answer(owner, id, 'DECLINED');
    expect(declined.body.user).not.toHaveProperty('email');
    expect(JSON.stringify(await list(helper))).not.toContain('owner@example.com');
    expect((await offer(helper)).status).toBe(409);
    expect((await answer(owner, id, 'ACCEPTED')).status).toBe(200);
  });

  it('lets only the owner report a message, and an admin hide it', async () => {
    const { id } = (await offer(helper)).body;
    const { user: admin } = await createTestUser();
    await prisma.user.update({ where: { id: admin.id }, data: { role: 'ADMIN' } });
    const report = (user) => as(user, 'post', '/api/reports', { joinRequestId: id, reason: 'SPAM' });
    const open = async () => (await as(admin, 'get', '/api/admin/reports')).body;

    expect((await report(stranger)).status).toBe(404);
    expect((await report(helper)).status).toBe(404);
    expect((await report(owner)).status).toBe(201);
    expect(await open()).toMatchObject([{ joinRequest: { id, message: 'I can help.', user: { username: helper.username } } }]);
    expect(JSON.stringify(await open())).not.toContain('@example.com');

    expect((await as(owner, 'patch', `/api/admin/requests/${id}`, { hidden: true })).status).toBe(403);
    expect((await as(admin, 'patch', `/api/admin/requests/${id}`, { hidden: true })).status).toBe(200);
    expect(await open()).toEqual([]);
    expect([(await list(owner)).received, (await list(helper)).sent]).toEqual([[], []]);
    expect((await as(owner, 'get', '/api/notifications')).body).toEqual([]);
    expect((await answer(owner, id, 'ACCEPTED')).status).toBe(404);
    expect((await offer(helper)).status).toBe(409);
  });

  it('keeps a reported message for the admin when its sender withdraws it', async () => {
    const { id } = (await offer(helper)).body;
    await as(owner, 'post', '/api/reports', { joinRequestId: id, reason: 'OFFENSIVE' });
    expect((await as(helper, 'delete', `/api/requests/${id}`)).status).toBe(204);
    expect((await list(owner)).received).toEqual([]);
    expect(await prisma.report.count({ where: { joinRequestId: id, status: 'OPEN' } })).toBe(1);
    expect((await as(helper, 'delete', `/api/requests/${id}`)).status).toBe(404);
  });

  it('lets only the sender withdraw, and only while it is waiting', async () => {
    const { id } = (await offer(helper)).body;
    expect((await as(owner, 'delete', `/api/requests/${id}`)).status).toBe(404);
    expect((await as(helper, 'delete', `/api/requests/${id}`)).status).toBe(204);
    const again = (await offer(helper)).body;
    await answer(owner, again.id, 'DECLINED');
    expect((await as(helper, 'delete', `/api/requests/${again.id}`)).status).toBe(404);
  });

  it('shows on the project page only what concerns the viewer', async () => {
    await offer(helper);
    const view = async (user) => (await as(user, 'get', `/api/projects/${project.id}`)).body;
    expect((await view(helper)).joinRequests).toEqual([{ id: expect.any(String), role: 'Tester', status: 'PENDING' }]);
    expect((await view(owner)).pendingRequests).toBe(1);
    expect((await view(stranger)).joinRequests).toEqual([]);
    expect(await view(stranger)).not.toHaveProperty('pendingRequests');
    expect(await view(null)).not.toHaveProperty('joinRequests');
  });

  it('stops one person from messaging too many projects at once', async () => {
    for (let i = 0; i < 10; i++) {
      const { id } = await createTestProject(owner.id);
      await prisma.joinRequest.create({ data: { role: 'Tester', message: 'Hi', userId: helper.id, projectId: id } });
    }
    expect((await offer(helper)).status).toBe(429);
  });

  it('hides requests from suspended accounts', async () => {
    await offer(helper);
    await prisma.user.update({ where: { id: helper.id }, data: { suspendedAt: new Date() } });
    expect((await list(owner)).received).toEqual([]);
  });
});
