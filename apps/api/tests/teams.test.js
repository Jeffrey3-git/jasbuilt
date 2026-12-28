import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import app from '../src/app.js';
import { prisma } from '../src/prisma/client.js';
import { resetDb, createTestUser } from './helpers.js';

const DAY = 24 * 60 * 60 * 1000;
const as = (user, method, path, body) =>
  request(app)[method](path).set('Authorization', `Bearer ${jwt.sign({ id: user.id }, process.env.JWT_SECRET)}`).send(body);
const post = { brings: ['Backend developer'], needs: ['UI/UX designer'], note: 'First hackathon!' };

describe('hackathon teams', () => {
  let ama, kofi, admin, hack, url;
  const team = async (user) => (await as(user, 'get', url)).body;
  const ask = (user, id, message = 'I design apps.') => as(user, 'post', `/api/team-posts/${id}/requests`, { message });
  const start = async () => {
    await as(ama, 'put', url, post);
    return (await team(kofi)).posts[0].id;
  };

  beforeEach(async () => {
    await resetDb();
    await prisma.opportunity.deleteMany();
    ({ user: ama } = await createTestUser({ username: 'ama' }));
    ({ user: kofi } = await createTestUser({ username: 'kofi' }));
    ({ user: admin } = await createTestUser({ username: 'boss' }));
    await prisma.user.update({ where: { id: admin.id }, data: { role: 'ADMIN' } });
    hack = await prisma.opportunity.create({
      data: {
        title: 'Hack Accra', organization: 'Hub', type: 'HACKATHON', location: 'Accra', description: 'Build.',
        url: 'https://example.com', expiresAt: new Date(Date.now() + 5 * DAY), status: 'PUBLISHED'
      }
    });
    url = `/api/opportunities/${hack.id}/team`;
  });
  afterAll(async () => {
    await prisma.opportunity.deleteMany();
    await resetDb();
    await prisma.$disconnect();
  });

  it('is for signed-in students, and checks what they send', async () => {
    expect((await request(app).get(url)).status).toBe(401);
    expect((await as(ama, 'put', url, { ...post, needs: [] })).status).toBe(400);
    expect((await as(ama, 'put', url, { ...post, brings: ['Wizard'] })).status).toBe(400);
    expect((await as(ama, 'put', url, { ...post, note: 'x'.repeat(301) })).status).toBe(400);

    await start();
    const seen = await team(kofi);
    expect(seen.posts[0]).toMatchObject({ ...post, myRequest: null, user: { username: 'ama' } });
    expect(JSON.stringify(seen)).not.toContain('@example.com');
    expect((await team(ama)).posts).toEqual([]);
    expect((await request(app).get('/api/opportunities')).body.opportunities[0].lookingForTeam).toBe(1);
  });

  it('shares emails only after accepting, and tells both people', async () => {
    const id = await start();
    expect((await ask(ama, id)).status).toBe(400);
    expect((await ask(kofi, id)).status).toBe(201);
    expect((await ask(kofi, id)).status).toBe(409);
    expect((await team(ama)).mine.pending).toBe(1);

    const requests = async (user) => (await as(user, 'get', '/api/requests')).body;
    const [waiting] = (await requests(ama)).teamReceived;
    expect(waiting).toMatchObject({ hackathon: { title: 'Hack Accra' }, user: { username: 'kofi' } });
    expect(waiting.user.email).toBeUndefined();
    expect((await requests(kofi)).teamSent[0].user.email).toBeUndefined();

    const answer = (user) => as(user, 'patch', `/api/team-requests/${waiting.id}`, { status: 'ACCEPTED' });
    expect((await answer(kofi)).status).toBe(404); // Only the person asked can accept
    expect((await answer(ama)).body.user.email).toBe(kofi.email);
    expect((await requests(kofi)).teamSent[0].user.email).toBe(ama.email);

    const alerts = async (user) => (await as(user, 'get', '/api/notifications')).body.map((n) => [n.type, n.hackathon.title]);
    expect(await alerts(ama)).toEqual([['TEAM_REQUEST', 'Hack Accra']]);
    expect(await alerts(kofi)).toEqual([['TEAM_ACCEPTED', 'Hack Accra']]);
  });

  it('stops new requests once the team is full, but keeps teammates in touch', async () => {
    const id = await start();
    const { body } = await ask(kofi, id);
    await as(ama, 'patch', `/api/team-requests/${body.id}`, { status: 'ACCEPTED' });

    expect((await as(ama, 'delete', url)).body).toEqual({ open: false });
    expect((await team(admin)).posts).toEqual([]);
    expect((await ask(admin, id)).status).toBe(404);
    expect((await as(kofi, 'get', '/api/requests')).body.teamSent[0]).toMatchObject({ teamOpen: false, user: { email: ama.email } });

    await as(ama, 'put', url, post);
    expect((await team(admin)).posts).toHaveLength(1);
  });

  it('closes with the hackathon, and only works for hackathons', async () => {
    const id = await start();
    await prisma.opportunity.update({ where: { id: hack.id }, data: { expiresAt: new Date(Date.now() - DAY) } });
    expect((await as(kofi, 'get', url)).status).toBe(404);
    expect((await ask(kofi, id)).status).toBe(404);
    await prisma.opportunity.update({ where: { id: hack.id }, data: { expiresAt: new Date(Date.now() + DAY), type: 'JOB' } });
    expect((await as(kofi, 'put', url, post)).status).toBe(404);
  });

  it('lets people withdraw, report and be moderated', async () => {
    const id = await start();
    const { body } = await ask(kofi, id, 'Send me money first');
    const report = (user, target) => as(user, 'post', '/api/reports', { reason: 'SCAM', ...target });

    expect((await report(admin, { teamRequestId: body.id })).status).toBe(404); // Private to the person asked
    expect((await report(ama, { teamRequestId: body.id })).status).toBe(201);
    expect((await report(kofi, { teamPostId: id })).status).toBe(201);
    expect((await as(admin, 'get', '/api/admin/reports')).body).toHaveLength(2);

    // Withdrawing a reported message hides it but keeps it for the admin
    expect((await as(kofi, 'delete', `/api/team-requests/${body.id}`)).status).toBe(204);
    expect((await as(ama, 'get', '/api/requests')).body.teamReceived).toEqual([]);
    expect(await prisma.teamRequest.count()).toBe(1);

    expect((await as(admin, 'patch', `/api/admin/team-posts/${id}`, { hidden: true })).status).toBe(200);
    expect((await as(admin, 'get', '/api/admin/reports')).body).toHaveLength(1);
    expect((await team(kofi)).posts).toEqual([]);
    expect((await as(ama, 'put', url, post)).status).toBe(403);
  });

  it('leaves out suspended accounts', async () => {
    await start();
    await prisma.user.update({ where: { id: ama.id }, data: { suspendedAt: new Date() } });
    expect((await team(kofi)).posts).toEqual([]);
  });
});
