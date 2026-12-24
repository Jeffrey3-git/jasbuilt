import { describe, it, expect, afterEach, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { prisma } from '../src/prisma/client.js';
import { resetDb, createTestUser } from './helpers.js';

// Counters last for the whole file, so each test uses its own addresses.
const remaining = async (ip) => {
  const res = await request(app).get('/api/projects').set('CF-Connecting-IP', ip);
  return Number(res.headers['ratelimit-remaining']);
};
const login = (ip, emailOrUsername, password) =>
  request(app).post('/api/auth/login').set('CF-Connecting-IP', ip).send({ emailOrUsername, password });

describe('rate limits', () => {
  beforeAll(async () => {
    await resetDb();
    await createTestUser({ username: 'ama', rawPassword: 'TestPass123' });
    await createTestUser({ username: 'kofi', rawPassword: 'TestPass123' });
  });
  afterEach(() => vi.unstubAllEnvs());
  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  it('counts each visitor separately on Render', async () => {
    vi.stubEnv('RENDER', 'true');
    expect(await remaining('203.0.113.1')).toBe(999);
    expect(await remaining('203.0.113.1')).toBe(998);
    expect(await remaining('203.0.113.2')).toBe(999);
  });

  it('ignores the header anywhere else, where a visitor could fake it', async () => {
    vi.stubEnv('RENDER', '');
    const first = await remaining('203.0.113.3');
    expect(await remaining('203.0.113.4')).toBe(first - 1);
  });

  it('blocks repeated wrong passwords for one account, not for others on the same network', async () => {
    vi.stubEnv('RENDER', 'true');
    for (let i = 0; i < 10; i++) expect((await login('203.0.113.5', 'ama', 'wrong')).status).not.toBe(429);

    const blocked = await login('203.0.113.5', 'AMA', 'TestPass123');
    expect(blocked.status).toBe(429);
    expect(blocked.body.message).toMatch(/failed sign-ins/);
    expect((await login('203.0.113.5', 'kofi', 'TestPass123')).status).toBe(200);
    expect((await login('203.0.113.6', 'ama', 'TestPass123')).status).toBe(200);
  });
});
