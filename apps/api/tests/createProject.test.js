import { describe, it, expect, beforeEach, afterAll, vi } from 'vitest';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import app from '../src/app.js';
import { prisma } from '../src/prisma/client.js';
import { saveScreenshot } from '../src/services/images.js';
import { resetDb, createTestProject, createTestUser } from './helpers.js';

// Nothing here should reach the real image storage
vi.mock('../src/services/images.js', () => ({ saveScreenshot: vi.fn(), uploadImage: vi.fn(), deleteImage: vi.fn() }));

let auth;
const ship = (extra = {}, file = { size: 100, type: 'image/png' }) => {
  const req = request(app).post('/api/projects').set('Authorization', auth);
  const fields = {
    title: 'My app', description: 'It works.', githubUrl: 'https://github.com/a/b', liveUrl: '', techStack: '["React"]', ...extra,
  };
  for (const [name, value] of Object.entries(fields)) req.field(name, value);
  return file ? req.attach('image', Buffer.alloc(file.size), { filename: 'a.png', contentType: file.type }) : req;
};

describe('shipping a project', () => {
  beforeEach(async () => {
    await resetDb();
    saveScreenshot.mockReset().mockResolvedValue('https://res.cloudinary.com/x/a.png');
    const { user } = await createTestUser();
    auth = `Bearer ${jwt.sign({ id: user.id }, process.env.JWT_SECRET)}`;
  });
  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  it('saves the project with its screenshot', async () => {
    const res = await ship({ liveUrl: 'https://my.app' });
    expect(res.status).toBe(201);
    expect(res.body.project).toMatchObject({
      title: 'My app', imageUrl: 'https://res.cloudinary.com/x/a.png', liveUrl: 'https://my.app/', tags: ['React'], feedbackRequest: null,
    });
  });

  it('counts a line break as one character', async () => {
    const res = await ship({ description: 'a\r\n'.repeat(1499) + 'ab' });
    expect(res.status).toBe(201);
    expect(res.body.project.description).toHaveLength(3000);
  });

  it('accepts technologies outside the list, without repeats', async () => {
    const res = await ship({ techStack: '["React","Flutter"," flutter ","C++"]' });
    expect(res.body.project.tags).toEqual(['React', 'Flutter', 'C++']);
  });

  it('saves who it is looking for and filters by it', async () => {
    const res = await ship({ lookingFor: '["Tester","Backend developer"]', lookingNote: ' For the login page ' });
    expect(res.body.project).toMatchObject({ lookingFor: ['Tester', 'Backend developer'], lookingNote: 'For the login page' });
    // A note means nothing without a role
    const plain = await ship({ title: 'Solo', lookingNote: 'Ignored' });
    expect(plain.body.project).toMatchObject({ lookingFor: [], lookingNote: null });

    const titles = async (query) => (await request(app).get('/api/projects').query(query)).body.map((p) => p.title);
    expect(await titles({ role: 'Tester' })).toEqual(['My app']);
    expect(await titles({ role: 'any' })).toEqual(['My app']);
    expect(await titles({ role: 'Mentor' })).toEqual([]);
    expect(await titles({})).toHaveLength(2);
  });

  it.each([
    ['a role that is not on the list', { lookingFor: '["Hacker"]' }],
    ['a very long note', { lookingFor: '["Tester"]', lookingNote: 'a'.repeat(301) }],
    ['a very long technology', { techStack: JSON.stringify(['a'.repeat(31)]) }],
    ['a repository link that runs code', { githubUrl: 'javascript:alert(1)' }],
    ['a demo link that runs code', { liveUrl: 'JavaScript:alert(1)' }],
    ['a data link', { liveUrl: 'data:text/html,hi' }],
    ['tags that are not a list', { techStack: '{"a":1}' }],
    ['tags that are not JSON', { techStack: 'React' }],
    ['a very long name', { title: 'a'.repeat(101) }],
    ['a missing description', { description: ' ' }],
  ])('rejects %s before storing anything', async (_, extra) => {
    expect((await ship(extra)).status).toBe(400);
    expect(saveScreenshot).not.toHaveBeenCalled();
  });

  it('rejects screenshots that are missing, too big or not images', async () => {
    expect((await ship({}, null)).status).toBe(400);
    expect((await ship({}, { size: 5 * 1024 * 1024 + 1, type: 'image/png' })).body.message).toMatch('5 MB');
    expect((await ship({}, { size: 100, type: 'image/svg+xml' })).status).toBe(400);
    saveScreenshot.mockRejectedValue({ http_code: 400, message: 'Invalid image file' });
    expect((await ship()).status).toBe(400);
    expect(await prisma.project.count()).toBe(0);
  });

  it('hides internal details when something breaks', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    saveScreenshot.mockRejectedValue(new Error('secret at C:/server'));
    const res = await ship();
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ message: 'Something went wrong on our side. Please try again.' });
  });

  it('checks comments are text of a sensible length', async () => {
    const { user } = await createTestUser();
    const project = await createTestProject(user.id);
    const comment = (content) =>
      request(app).post(`/api/projects/${project.id}/comments`).set('Authorization', auth).send({ content });
    expect((await comment(' Nice ')).body.content).toBe('Nice');
    for (const bad of [{ a: 1 }, ' ', 'a'.repeat(4001)]) expect((await comment(bad)).status).toBe(400);
  });
});
