import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import app from '../src/app.js';
import { prisma } from '../src/prisma/client.js';
import { resetDb, createTestProject, createTestUser } from './helpers.js';

const signed = (user, method, path) =>
  request(app)[method](path).set('Authorization', `Bearer ${jwt.sign({ id: user.id }, process.env.JWT_SECRET)}`);
const save = (user, body) => signed(user, 'put', '/api/users/me/details').send(body);
let ama, kofi;
const find = async (query = '') => (await signed(kofi, 'get', `/api/users${query}`)).body.people.map((p) => p.username);

describe('skills and people', () => {
  beforeEach(async () => {
    await resetDb();
    ({ user: ama } = await createTestUser({ username: 'ama', name: 'Ama Mensah' }));
    ({ user: kofi } = await createTestUser({ username: 'kofi', name: 'Kofi Boateng', school: 'KNUST' }));
  });
  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  it('lists nobody until they choose it, and never shows emails', async () => {
    expect(await find()).toEqual([]);
    expect((await save(ama, { skills: ['Python'] })).status).toBe(200);
    expect(await find()).toEqual([]);

    await save(ama, { skills: ['Python'], listed: true });
    expect((await request(app).get('/api/users')).status).toBe(401);
    const { body } = await signed(kofi, 'get', '/api/users');
    expect(body.people).toHaveLength(1);
    expect(JSON.stringify(body)).not.toContain(ama.email);
    expect(body.people[0]).not.toHaveProperty('password');
    expect((await request(app).put('/api/users/me/details').send({})).status).toBe(401);
  });

  it('tidies skills and refuses too many, too long or none when listed', async () => {
    const { body } = await save(ama, { bio: '  I build\nthings ', skills: [' Flutter ', 'flutter', '', 5, 'SQL'], openToTeam: true });
    expect(body).toEqual({ bio: 'I build things', skills: ['Flutter', 'SQL'], openToTeam: true, listed: false });
    expect((await signed(ama, 'get', '/api/users/me/details')).body).toEqual(body);

    expect((await save(ama, { skills: Array.from({ length: 11 }, (_, i) => `s${i}`) })).status).toBe(400);
    expect((await save(ama, { skills: ['x'.repeat(31)] })).status).toBe(400);
    expect((await save(ama, { bio: 'x'.repeat(161) })).status).toBe(400);
    expect((await save(ama, { skills: [], listed: true })).status).toBe(400);
  });

  it('searches by name or skill and filters by school and availability', async () => {
    await save(ama, { skills: ['Machine learning'], listed: true, openToTeam: true });
    await save(kofi, { skills: ['Python', 'C/C++'], listed: true });

    expect(await find('?q=MACHINE')).toEqual(['ama']);
    expect(await find('?q=@kof')).toEqual(['kofi']);
    expect(await find('?q=boateng')).toEqual(['kofi']);
    expect(await find('?q=%25')).toEqual([]);
    expect(await find('?school=KNUST')).toEqual(['kofi']);
    expect(await find('?open=1')).toEqual(['ama']);
    expect(await find('?q=python&open=1')).toEqual([]);
  });

  it('puts builders first, counts helpful reviews and leaves out suspended accounts', async () => {
    await save(ama, { skills: ['Python'], listed: true });
    await save(kofi, { skills: ['Python'], listed: true });
    const project = await createTestProject(ama.id);
    const review = { userId: kofi.id, projectId: project.id, content: 'Nice' };
    await prisma.comment.createMany({
      data: [{ ...review, helpfulAt: new Date() }, review, { ...review, helpfulAt: new Date(), hiddenAt: new Date() }]
    });

    expect(await find()).toEqual(['ama', 'kofi']);
    const { body } = await request(app).get('/api/users/profile/kofi');
    expect(body).toMatchObject({ skills: ['Python'], _count: { projects: 0, comments: 1 } });

    await prisma.user.update({ where: { id: ama.id }, data: { suspendedAt: new Date() } });
    expect(await find()).toEqual(['kofi']);
  });
});
