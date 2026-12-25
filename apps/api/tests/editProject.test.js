import { describe, it, expect, beforeEach, afterAll, vi } from 'vitest';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import app from '../src/app.js';
import { prisma } from '../src/prisma/client.js';
import { deleteScreenshot, saveScreenshot } from '../src/services/images.js';
import { resetDb, createTestProject, createTestUser } from './helpers.js';

// Nothing here should reach the real image storage
vi.mock('../src/services/images.js', () => ({
  saveScreenshot: vi.fn(), deleteScreenshot: vi.fn(), uploadImage: vi.fn(), deleteImage: vi.fn(),
}));

const bearer = (user) => `Bearer ${jwt.sign({ id: user.id }, process.env.JWT_SECRET)}`;
const OLD = 'https://res.cloudinary.com/x/image/upload/v1/old.png';
const NEW = 'https://res.cloudinary.com/x/image/upload/v2/new.png';

let owner, other, project;
const edit = (user, extra = {}, type) => {
  const req = request(app).patch(`/api/projects/${project.id}`);
  if (user) req.set('Authorization', bearer(user));
  const fields = { title: 'Better name', description: 'Now it works.', githubUrl: 'https://github.com/a/b', techStack: '["Vue"]', ...extra };
  for (const [name, value] of Object.entries(fields)) req.field(name, value);
  return type ? req.attach('image', Buffer.alloc(100), { filename: 'a.png', contentType: type }) : req;
};
const remove = (user) => request(app).delete(`/api/projects/${project.id}`).set('Authorization', bearer(user));

describe('changing a shipped project', () => {
  beforeEach(async () => {
    await resetDb();
    saveScreenshot.mockReset().mockResolvedValue(NEW);
    deleteScreenshot.mockReset().mockResolvedValue();
    ({ user: owner } = await createTestUser());
    ({ user: other } = await createTestUser());
    project = await createTestProject(owner.id, { imageUrl: OLD, liveUrl: 'https://old.app/', feedbackRequest: 'Old?' });
  });
  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  it('lets the owner edit it and keeps the screenshot', async () => {
    const res = await edit(owner);
    expect(res.status).toBe(200);
    expect(res.body.project).toMatchObject({
      title: 'Better name', tags: ['Vue'], imageUrl: OLD, liveUrl: null, feedbackRequest: null, authorId: owner.id,
    });
    expect(saveScreenshot).not.toHaveBeenCalled();
    expect(deleteScreenshot).not.toHaveBeenCalled();
  });

  it('replaces the screenshot and removes the old file', async () => {
    expect((await edit(owner, {}, 'image/png')).body.project.imageUrl).toBe(NEW);
    expect(deleteScreenshot).toHaveBeenCalledExactlyOnceWith(OLD);
  });

  it('applies the same checks as shipping', async () => {
    expect((await edit(owner, { githubUrl: 'javascript:alert(1)' }, 'image/png')).status).toBe(400);
    expect((await edit(owner, {}, 'image/svg+xml')).status).toBe(400);
    expect(saveScreenshot).not.toHaveBeenCalled();
    saveScreenshot.mockRejectedValue({ http_code: 400 });
    expect((await edit(owner, {}, 'image/png')).status).toBe(400);
    expect((await prisma.project.findUnique({ where: { id: project.id } })).title).toBe('Test Project');
  });

  it('only lets the owner edit or delete, and ignores a new author or hidden state', async () => {
    expect((await edit(null)).status).toBe(401);
    expect((await edit(other, {}, 'image/png')).status).toBe(403);
    expect((await remove(other)).status).toBe(403);
    expect(saveScreenshot).not.toHaveBeenCalled();

    await prisma.project.update({ where: { id: project.id }, data: { hiddenAt: new Date() } });
    expect((await edit(other)).status).toBe(404);
    const res = await edit(owner, { authorId: other.id, hiddenAt: '' });
    expect(res.body.project.authorId).toBe(owner.id);
    expect(res.body.project.hiddenAt).not.toBeNull();
  });

  it('deletes it with its upvotes, comments and screenshot', async () => {
    await prisma.upvote.create({ data: { userId: other.id, projectId: project.id } });
    await prisma.comment.create({ data: { userId: other.id, projectId: project.id, content: 'Nice' } });
    expect((await remove(owner)).status).toBe(204);
    expect(await prisma.project.count()).toBe(0);
    expect(await prisma.comment.count()).toBe(0);
    expect(deleteScreenshot).toHaveBeenCalledExactlyOnceWith(OLD);
    expect((await remove(owner)).status).toBe(404);
  });
});
