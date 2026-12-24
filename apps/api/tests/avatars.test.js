import { describe, it, expect, vi, beforeEach, afterAll } from 'vitest';
import jwt from 'jsonwebtoken';
import request from 'supertest';

// No real uploads from tests.
vi.mock('../src/services/avatars.js', () => ({ saveAvatar: vi.fn(), deleteAvatar: vi.fn() }));

const { saveAvatar, deleteAvatar } = await import('../src/services/avatars.js');
const { default: app } = await import('../src/app.js');
const { prisma } = await import('../src/prisma/client.js');
const { resetDb, createTestUser } = await import('./helpers.js');

const URL = 'https://res.cloudinary.com/demo/image/upload/v1/jasbuilt_avatars/a.jpg';
const bearer = (user) => `Bearer ${jwt.sign({ id: user.id }, process.env.JWT_SECRET)}`;
const upload = (user, file = Buffer.from('photo'), contentType = 'image/png') => {
  const req = request(app).put('/api/users/me/avatar');
  if (user) req.set('Authorization', bearer(user));
  return req.attach('avatar', file, { filename: 'me.png', contentType });
};
const stored = async (user) => (await prisma.user.findUnique({ where: { id: user.id } })).avatarUrl;

describe('profile photos', () => {
  let user, other;

  beforeEach(async () => {
    await resetDb();
    vi.resetAllMocks();
    saveAvatar.mockResolvedValue(URL);
    ({ user } = await createTestUser());
    ({ user: other } = await createTestUser());
  });
  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  it('saves your photo and shows it on your public profile and session', async () => {
    const res = await upload(user);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ avatarUrl: URL });
    expect(saveAvatar).toHaveBeenCalledWith(user.id, Buffer.from('photo'));
    expect(await stored(other)).toBeNull();

    const profile = await request(app).get(`/api/users/profile/${user.username}`);
    expect(profile.body.avatarUrl).toBe(URL);
    const me = await request(app).get('/api/auth/me').set('Authorization', bearer(user));
    expect(me.body.user.avatarUrl).toBe(URL);
  });

  it('rejects signed-out visitors, wrong file types, oversized files and empty requests', async () => {
    expect((await upload(null)).status).toBe(401);
    expect((await upload(user, Buffer.from('<svg/>'), 'image/svg+xml')).status).toBe(400);

    const big = await upload(user, Buffer.alloc(5 * 1024 * 1024 + 1));
    expect(big.status).toBe(400);
    expect(big.body.message).toMatch(/smaller than 5 MB/);

    const empty = await request(app).put('/api/users/me/avatar').set('Authorization', bearer(user));
    expect(empty.status).toBe(400);
    expect(saveAvatar).not.toHaveBeenCalled();
  });

  it('keeps the current photo when the new file is not a real image', async () => {
    await prisma.user.update({ where: { id: user.id }, data: { avatarUrl: URL } });
    saveAvatar.mockRejectedValue({ http_code: 400, message: 'Invalid image file' });

    expect((await upload(user)).status).toBe(400);
    expect(await stored(user)).toBe(URL);
  });

  it('removes your own photo', async () => {
    await upload(user);
    const res = await request(app).delete('/api/users/me/avatar').set('Authorization', bearer(user));

    expect(res.status).toBe(200);
    expect(await stored(user)).toBeNull();
    expect(deleteAvatar).toHaveBeenCalledWith(user.id);
  });

  it("lets an admin remove someone else's photo", async () => {
    await upload(user);
    await prisma.user.update({ where: { id: other.id }, data: { role: 'ADMIN' } });
    const remove = (id) => request(app).delete(`/api/admin/users/${id}/avatar`).set('Authorization', bearer(other));

    expect((await remove(user.id)).status).toBe(200);
    expect(await stored(user)).toBeNull();
    expect((await remove('missing')).status).toBe(404);
  });
});
