import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import app from '../src/app.js';
import { prisma } from '../src/prisma/client.js';
import { resetDb, createTestUser } from './helpers.js';

const day = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
const job = (extra) => ({
  title: 'Frontend intern', organization: 'Acme', type: 'INTERNSHIP', location: 'Accra',
  description: 'Build things.', url: 'https://acme.com/apply', tags: ['React'], ...extra,
});
const signIn = async (role) => {
  const { user } = await createTestUser();
  if (role) await prisma.user.update({ where: { id: user.id }, data: { role } });
  const token = jwt.sign({ id: user.id }, process.env.JWT_SECRET);
  return (method, path) => request(app)[method](`/api${path}`).set('Authorization', `Bearer ${token}`);
};
const listed = async (query = '') =>
  (await request(app).get(`/api/opportunities${query}`)).body.opportunities.map((o) => o.title);

describe('opportunities', () => {
  beforeEach(async () => {
    await prisma.opportunity.deleteMany();
    await resetDb();
  });
  afterAll(async () => {
    await prisma.opportunity.deleteMany();
    await resetDb();
    await prisma.$disconnect();
  });

  it('holds a suggestion until an admin approves it', async () => {
    expect((await request(app).post('/api/opportunities').send(job())).status).toBe(401);
    const student = await signIn();
    const admin = await signIn('ADMIN');

    const created = await student('post', '/opportunities').send(job({ status: 'PUBLISHED' }));
    expect(created.status).toBe(201);
    expect(created.body.status).toBe('PENDING');
    expect(await listed()).toEqual([]);

    const [waiting] = (await admin('get', '/admin/opportunities')).body;
    expect(waiting.submittedBy.username).toBeTruthy();
    const move = (status) => admin('patch', `/admin/opportunities/${waiting.id}`).send({ status });
    await move('PUBLISHED');
    expect(await listed()).toEqual(['Frontend intern']);
    await move('REJECTED');
    expect(await listed()).toEqual([]);
    expect((await move('NOPE')).status).toBe(400);
    expect((await admin('patch', '/admin/opportunities/x').send({ status: 'PENDING' })).status).toBe(404);
  });

  it('publishes an admin post at once, filters, and sorts by closing date', async () => {
    const admin = await signIn('ADMIN');
    const post = (body) => admin('post', '/opportunities').send(job(body));
    await post({ deadline: day(20) });
    await post({ title: 'Hack Accra', type: 'HACKATHON', location: 'Kumasi', tags: [], field: 'Cybersecurity', eventDate: day(10), deadline: day(5) });
    await post({ title: 'Later', type: 'JOB', deadline: day(30) });

    expect(await listed()).toEqual(['Later', 'Hack Accra', 'Frontend intern']);
    expect(await listed('?type=HACKATHON')).toEqual(['Hack Accra']);
    expect(await listed('?location=Accra&type=JOB')).toEqual(['Later']);
    // Listings open to any field show up under every field
    expect(await listed('?field=Data%20%26%20AI')).toEqual(['Later', 'Frontend intern']);
    expect(await listed('?field=Cybersecurity&type=HACKATHON')).toEqual(['Hack Accra']);
    expect(await listed('?q=acme&sort=closing')).toEqual(['Hack Accra', 'Frontend intern', 'Later']);
  });

  it('drops listings once they close', async () => {
    const admin = await signIn('ADMIN');
    const { body } = await admin('post', '/opportunities').send(job({ deadline: day(0) }));
    expect(await listed()).toHaveLength(1); // Open until the end of its last day

    await prisma.opportunity.update({ where: { id: body.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect(await listed()).toEqual([]);

    const open = (await admin('post', '/opportunities').send(job())).body;
    expect(Math.round((new Date(open.expiresAt) - Date.now()) / 86400000)).toBe(45);
  });

  it.each([
    ['no title', { title: ' ' }],
    ['an unknown type', { type: 'GIG' }],
    ['an unsafe link', { url: 'javascript:alert(1)' }],
    ['a past deadline', { deadline: day(-2) }],
    ['a date that does not exist', { deadline: '2099-02-31' }],
    ['a hackathon without a date', { type: 'HACKATHON' }],
    ['a deadline after the event', { type: 'EVENT', eventDate: day(3), deadline: day(4) }],
    ['too many technologies', { tags: ['a', 'b', 'c', 'd', 'e', 'f'] }],
  ])('rejects %s', async (_, extra) => {
    const student = await signIn();
    expect((await student('post', '/opportunities').send(job(extra))).status).toBe(400);
  });

  it('limits how many one person can have waiting', async () => {
    const student = await signIn();
    for (let i = 0; i < 5; i++) await student('post', '/opportunities').send(job());
    expect((await student('post', '/opportunities').send(job())).status).toBe(429);
  });

  it('lets people report one, and settles the reports when it is taken down', async () => {
    const admin = await signIn('ADMIN');
    const student = await signIn();
    const [a, b] = [
      (await student('post', '/opportunities').send(job())).body,
      (await admin('post', '/opportunities').send(job({ title: 'Other' }))).body,
    ];
    const reader = await signIn();
    const report = (as, id) => as('post', '/reports').send({ opportunityId: id, reason: 'SCAM', details: 'Asked for money' });

    expect((await report(reader, a.id)).status).toBe(404); // Still waiting for review
    await admin('patch', `/admin/opportunities/${a.id}`).send({ status: 'PUBLISHED' });
    expect((await report(student, a.id)).status).toBe(400); // Their own
    expect((await report(reader, a.id)).status).toBe(201);
    expect((await report(reader, a.id)).status).toBe(409);
    expect((await report(reader, b.id)).status).toBe(201);

    const open = async () => (await admin('get', '/admin/reports')).body;
    const [first] = await open();
    expect(first).toMatchObject({ reason: 'SCAM', opportunity: { title: 'Frontend intern', url: 'https://acme.com/apply' } });

    await admin('post', `/admin/reports/${first.id}/dismiss`);
    expect((await open()).map((r) => r.opportunity.title)).toEqual(['Other']); // Only that one is closed
    await admin('patch', `/admin/opportunities/${b.id}`).send({ status: 'REJECTED' });
    expect(await open()).toEqual([]);
  });
});
