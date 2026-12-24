import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import app from '../src/app.js';
import { prisma } from '../src/prisma/client.js';
import { resetDb, createTestUser, createTestProject } from './helpers.js';

const bearer = (user) => `Bearer ${jwt.sign({ id: user.id }, process.env.JWT_SECRET)}`;
const as = (user, method, path) => {
  const req = request(app)[method](path);
  return user ? req.set('Authorization', bearer(user)) : req;
};

describe('moderation', () => {
  let admin, author, reader, project, comment;

  beforeEach(async () => {
    await resetDb();
    ({ user: admin } = await createTestUser());
    ({ user: author } = await createTestUser());
    ({ user: reader } = await createTestUser());
    await prisma.user.update({ where: { id: admin.id }, data: { role: 'ADMIN' } });
    project = await createTestProject(author.id);
    comment = await prisma.comment.create({
      data: { content: 'Rude words', userId: author.id, projectId: project.id },
    });
  });

  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  it.each([
    ['get', '/stats'],
    ['get', '/reports'],
    ['post', '/reports/x/dismiss'],
    ['get', '/projects'],
    ['patch', '/projects/x'],
    ['get', '/comments'],
    ['patch', '/comments/x'],
    ['get', '/threads'],
    ['patch', '/threads/x'],
    ['patch', '/replies/x'],
    ['get', '/news'],
    ['post', '/news'],
    ['post', '/news/fetch'],
    ['patch', '/news/x'],
    ['get', '/opportunities'],
    ['patch', '/opportunities/x'],
    ['get', '/users'],
    ['patch', '/users/x'],
    ['delete', '/users/x/avatar'],
  ])('keeps non-admins out of %s /api/admin%s', async (method, path) => {
    expect((await as(null, method, `/api/admin${path}`)).status).toBe(401);
    expect((await as(reader, method, `/api/admin${path}`)).status).toBe(403);
  });

  it('never lets someone make themselves an admin by registering', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Eve', username: 'eve', email: 'eve@example.com', password: 'Secret123', school: 'UG', role: 'ADMIN',
    });
    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('USER');
  });

  it('accepts one valid report per person and rejects bad ones', async () => {
    const report = (user, body) => as(user, 'post', '/api/reports').send(body);
    const valid = { projectId: project.id, reason: 'STOLEN', details: 'Copied repo' };

    expect((await report(null, valid)).status).toBe(401);
    expect((await report(reader, valid)).status).toBe(201);
    expect((await report(reader, valid)).status).toBe(409);
    expect((await report(author, valid)).status).toBe(400);
    expect((await report(reader, { ...valid, reason: 'BORED' })).status).toBe(400);
    expect((await report(reader, { ...valid, commentId: comment.id })).status).toBe(400);
    expect((await report(reader, { commentId: 'missing', reason: 'SPAM' })).status).toBe(404);
  });

  it('hides a project everywhere, settles its reports, and can restore it', async () => {
    await as(reader, 'post', '/api/reports').send({ projectId: project.id, reason: 'SPAM' });
    const url = `/api/projects/${project.id}`;

    expect((await as(admin, 'patch', `/api/admin/projects/${project.id}`).send({ hidden: true })).status).toBe(200);

    expect((await request(app).get('/api/projects')).body).toHaveLength(0);
    expect((await request(app).get('/api/projects/leaderboard')).body).toHaveLength(0);
    expect((await request(app).get('/api/leaderboard')).body).toHaveLength(0);
    expect((await request(app).get(`/api/users/profile/${author.username}`)).body.projects).toHaveLength(0);
    expect((await request(app).get(url)).status).toBe(404);
    expect((await as(reader, 'get', url)).status).toBe(404);
    expect((await as(author, 'get', url)).status).toBe(200);
    expect((await as(admin, 'get', url)).status).toBe(200);
    expect((await as(reader, 'post', `${url}/upvote`)).status).toBe(404);
    expect((await as(reader, 'post', `${url}/comments`).send({ content: 'hi' })).status).toBe(404);
    expect((await as(admin, 'get', '/api/admin/reports')).body).toHaveLength(0);

    await as(admin, 'patch', `/api/admin/projects/${project.id}`).send({ hidden: false });
    expect((await request(app).get('/api/projects')).body).toHaveLength(1);
  });

  it('hides a comment from the thread and the count', async () => {
    await as(admin, 'patch', `/api/admin/comments/${comment.id}`).send({ hidden: true });

    const { body } = await request(app).get(`/api/projects/${project.id}`);
    expect(body.comments).toHaveLength(0);
    expect(body._count.comments).toBe(0);
  });

  it('lists only hidden comments, searchable, and restores them to the thread', async () => {
    await prisma.comment.create({ data: { content: 'Nice work', userId: reader.id, projectId: project.id } });
    const hidden = async (q = '') => (await as(admin, 'get', `/api/admin/comments?q=${q}`)).body;
    expect(await hidden()).toEqual([]);

    await as(admin, 'patch', `/api/admin/comments/${comment.id}`).send({ hidden: true });
    expect(await hidden()).toMatchObject([
      { id: comment.id, content: 'Rude words', user: { username: author.username }, project: { id: project.id } },
    ]);
    expect(await hidden('RUDE')).toHaveLength(1);
    expect(await hidden(author.username)).toHaveLength(1);
    expect(await hidden('nice')).toHaveLength(0);

    await as(admin, 'patch', `/api/admin/comments/${comment.id}`).send({ hidden: false });
    expect(await hidden()).toEqual([]);
    const { body } = await request(app).get(`/api/projects/${project.id}`);
    expect(body.comments).toHaveLength(2);
    expect(body._count.comments).toBe(2);
  });

  it('dismisses every open report on the same item without touching others', async () => {
    await as(reader, 'post', '/api/reports').send({ projectId: project.id, reason: 'SPAM' });
    await as(admin, 'post', '/api/reports').send({ projectId: project.id, reason: 'OTHER' });
    await as(reader, 'post', '/api/reports').send({ commentId: comment.id, reason: 'OFFENSIVE' });

    const { body: open } = await as(admin, 'get', '/api/admin/reports');
    expect(open).toHaveLength(3);
    await as(admin, 'post', `/api/admin/reports/${open.find((r) => r.project).id}/dismiss`);

    const { body: left } = await as(admin, 'get', '/api/admin/reports');
    expect(left.map((r) => r.comment?.id)).toEqual([comment.id]);
    expect((await request(app).get('/api/projects')).body).toHaveLength(1);
  });

  it('suspends an account immediately, blocks signing in, and can lift it', async () => {
    const login = () =>
      request(app).post('/api/auth/login').send({ emailOrUsername: author.username, password: 'TestPass123' });
    const suspend = (id, suspended) => as(admin, 'patch', `/api/admin/users/${id}`).send({ suspended });

    expect((await suspend(author.id, true)).status).toBe(200);
    expect((await as(author, 'get', '/api/auth/me')).status).toBe(403);
    expect((await as(author, 'post', `/api/projects/${project.id}/comments`).send({ content: 'hi' })).status).toBe(403);
    expect((await login()).status).toBe(403);

    await suspend(author.id, false);
    expect((await login()).status).toBe(200);
    expect((await suspend(admin.id, true)).status).toBe(400);
  });

  it('never returns private fields in the admin user list', async () => {
    const { body } = await as(admin, 'get', '/api/admin/users?q=testuser');
    expect(body).toHaveLength(3);
    expect(Object.keys(body[0])).not.toEqual(expect.arrayContaining(['password']));
    expect(Object.keys(body[0])).not.toEqual(expect.arrayContaining(['email']));
  });
});
