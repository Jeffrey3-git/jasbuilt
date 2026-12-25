import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import app from '../src/app.js';
import { prisma } from '../src/prisma/client.js';
import { resetDb, createTestProject, createTestUser } from './helpers.js';

const HOUR = 60 * 60 * 1000;
let user;
const post = (path, body) =>
  request(app)
    .post(path)
    .set('Authorization', `Bearer ${jwt.sign({ id: user.id }, process.env.JWT_SECRET)}`)
    .send(body);
const discuss = () => post('/api/discussions', { title: 'Hi', body: 'There', tags: ['General'] });
const age = (hours) => prisma.user.update({ where: { id: user.id }, data: { createdAt: new Date(Date.now() - hours * HOUR) } });

describe('first-day limits', () => {
  beforeEach(async () => {
    await resetDb();
    await prisma.opportunity.deleteMany();
    ({ user } = await createTestUser());
    await age(20.5);
  });
  afterAll(async () => {
    await prisma.opportunity.deleteMany();
    await resetDb();
    await prisma.$disconnect();
  });

  it('stops a fourth discussion, says when to come back, and lifts after a day', async () => {
    for (let i = 0; i < 3; i++) expect((await discuss()).status).toBe(201);
    const res = await discuss();
    expect(res.status).toBe(429);
    expect(res.body.message).toBe('New accounts can post up to 3 discussions on their first day. You can post more in about 4 hours.');

    await age(24.1);
    expect((await discuss()).status).toBe(201);
  });

  it('counts comments and replies together', async () => {
    const project = await createTestProject(user.id);
    const { body: thread } = await discuss();
    await prisma.comment.createMany({ data: Array(10).fill({ content: 'a', userId: user.id, projectId: project.id }) });
    await prisma.reply.createMany({ data: Array(9).fill({ content: 'a', userId: user.id, threadId: thread.id }) });

    const comment = () => post(`/api/projects/${project.id}/comments`, { content: 'Nice' });
    expect((await comment()).status).toBe(201);
    expect((await comment()).status).toBe(429);
    expect((await post(`/api/discussions/${thread.id}/replies`, { content: 'Nice' })).status).toBe(429);
  });

  it('limits projects and opportunities, but not admins', async () => {
    for (let i = 0; i < 2; i++) await createTestProject(user.id);
    const ship = () =>
      request(app)
        .post('/api/projects')
        .set('Authorization', `Bearer ${jwt.sign({ id: user.id }, process.env.JWT_SECRET)}`)
        .attach('image', Buffer.from('x'), { filename: 'a.png', contentType: 'image/png' });
    await prisma.opportunity.createMany({
      data: Array(2).fill(0).map((_, i) => ({ title: `Role ${i}`, organization: 'Acme', type: 'JOB', url: `https://acme.com/${i}`, location: 'Accra', description: 'Work', submittedById: user.id, expiresAt: new Date(Date.now() + HOUR) }))
    });
    expect((await post('/api/opportunities', {})).status).toBe(429);
    expect((await ship()).status).toBe(429);
    await prisma.user.update({ where: { id: user.id }, data: { role: 'ADMIN' } });
    expect((await post('/api/opportunities', {})).status).toBe(400); // Past the limit, to the form's own checks
    expect((await ship()).status).toBe(400);
  });
});
