import { describe, it, expect, vi, beforeEach } from 'vitest';
import jwt from 'jsonwebtoken';
import request from 'supertest';

// Prisma is mocked, so this file runs without a database.
const { prisma } = vi.hoisted(() => ({
  prisma: {
    project: { findMany: vi.fn(), findUnique: vi.fn() },
    user: { findUnique: vi.fn() },
  },
}));
vi.mock('../src/prisma/client.js', () => ({ prisma }));

const { default: app } = await import('../src/app.js');

const routes = [
  ['/api/projects', prisma.project.findMany, (q) => q.include.upvotes],
  ['/api/projects/p1', prisma.project.findUnique, (q) => q.include.upvotes],
  ['/api/users/profile/kofi', prisma.user.findUnique, (q) => q.select.projects.include.upvotes],
];

describe.each(routes)('viewer upvote on GET %s', (path, query, upvotesOf) => {
  beforeEach(() => query.mockReset().mockResolvedValue({}));

  it("asks only for the signed-in viewer's own vote", async () => {
    const token = jwt.sign({ id: 'u1' }, process.env.JWT_SECRET);
    const res = await request(app).get(path).set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(upvotesOf(query.mock.calls[0][0])).toEqual({ where: { userId: 'u1' }, select: { id: true } });
  });

  it('stays public for anonymous viewers and bad tokens', async () => {
    const anonymous = await request(app).get(path);
    const badToken = await request(app).get(path).set('Authorization', 'Bearer nope');

    expect([anonymous.status, badToken.status]).toEqual([200, 200]);
    expect(upvotesOf(query.mock.calls[0][0])).toBeUndefined();
    expect(upvotesOf(query.mock.calls[1][0])).toBeUndefined();
  });
});
