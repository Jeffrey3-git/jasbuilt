import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { prisma } from '../src/prisma/client.js';
import { resetDb, createTestUser } from './helpers.js';

describe('auth', () => {
  beforeEach(resetDb);
  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  describe('POST /api/auth/register', () => {
    it('creates a user and returns a token', async () => {
      const res = await request(app).post('/api/auth/register').send({
        name: 'Jane Dev',
        username: 'janedev',
        email: 'jane@example.com',
        password: 'SecurePass123',
        school: 'UG',
      });

      expect(res.status).toBe(201);
      expect(res.body.token).toBeTruthy();
      expect(res.body.user.username).toBe('janedev');
      expect(res.body.user.password).toBeUndefined();
    });

    it('hashes the password rather than storing it in plain text', async () => {
      await request(app).post('/api/auth/register').send({
        name: 'Jane Dev',
        username: 'janedev',
        email: 'jane@example.com',
        password: 'SecurePass123',
        school: 'UG',
      });

      const stored = await prisma.user.findUnique({ where: { username: 'janedev' } });
      expect(stored.password).not.toBe('SecurePass123');
      expect(stored.password.startsWith('$2')).toBe(true); // bcrypt hash prefix
    });

    it('rejects a duplicate email or username with 409', async () => {
      await createTestUser({ username: 'taken', email: 'taken@example.com' });

      const res = await request(app).post('/api/auth/register').send({
        name: 'Someone Else',
        username: 'taken',
        email: 'different@example.com',
        password: 'SecurePass123',
        school: 'UG',
      });

      expect(res.status).toBe(409);
    });

    it('rejects a registration missing required fields with 400', async () => {
      const res = await request(app).post('/api/auth/register').send({ email: 'incomplete@example.com' });
      expect(res.status).toBe(400);
    });
  });

  describe('POST /api/auth/login', () => {
    it('logs in with correct username + password', async () => {
      const { user, rawPassword } = await createTestUser({ username: 'loginuser' });

      const res = await request(app)
        .post('/api/auth/login')
        .send({ emailOrUsername: user.username, password: rawPassword });

      expect(res.status).toBe(200);
      expect(res.body.token).toBeTruthy();
      expect(res.body.user.id).toBe(user.id);
    });

    it('logs in with correct email + password', async () => {
      const { user, rawPassword } = await createTestUser({ email: 'byemail@example.com' });

      const res = await request(app)
        .post('/api/auth/login')
        .send({ emailOrUsername: user.email, password: rawPassword });

      expect(res.status).toBe(200);
      expect(res.body.token).toBeTruthy();
    });

    it('rejects a wrong password with 401', async () => {
      const { user } = await createTestUser();

      const res = await request(app)
        .post('/api/auth/login')
        .send({ emailOrUsername: user.username, password: 'wrong-password' });

      expect(res.status).toBe(401);
    });

    it('rejects a nonexistent user with 401', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ emailOrUsername: 'nobody_here', password: 'whatever123' });

      expect(res.status).toBe(401);
    });
  });
  describe('account safety', () => {
    const signUp = (extra) =>
      request(app).post('/api/auth/register').send({
        name: 'Jane Dev', username: 'jane.dev-2', email: 'Jane@Example.com', password: 'SecurePass123', school: 'UG', ...extra,
      });
    const signIn = (emailOrUsername, password = 'SecurePass123') =>
      request(app).post('/api/auth/login').send({ emailOrUsername, password });

    it.each([
      ['a space in the username', { username: 'jane dev' }],
      ['a username that is an email', { username: 'jane@example.com' }],
      ['a username with other symbols', { username: 'jane<b>' }],
      ['a username ending in a symbol', { username: 'jane_' }],
      ['a username that is too short', { username: 'jd' }],
      ['a username that is too long', { username: 'j'.repeat(21) }],
      ['a reserved username', { username: 'JAS.Built' }],
      ['an invalid email', { email: 'not-an-email' }],
      ['a short password', { password: 'abc1234' }],
      ['a common password', { password: 'Password123' }],
      ['the username as the password', { password: 'Jane.Dev-2' }],
      ['a password that is not text', { password: 1234567890 }],
      ['a missing body', { name: undefined }],
    ])('rejects %s', async (_, extra) => {
      const res = await signUp(extra);
      expect(res.status).toBe(400);
      expect(res.body.message).toBeTruthy();
    });

    it('treats names and emails that differ only by capitals as the same', async () => {
      expect((await signUp()).status).toBe(201);
      expect((await signUp({ username: 'Jane.Dev-2', email: 'other@example.com' })).status).toBe(409);
      expect((await signUp({ username: 'other', email: 'JANE@example.com' })).status).toBe(409);
      // _ is not a wildcard
      expect((await signUp({ username: 'jane_dev-2', email: 'third@example.com' })).status).toBe(201);

      expect((await signIn('JANE@EXAMPLE.COM')).body.user.username).toBe('jane.dev-2');
      expect((await signIn('JANE.dev-2')).status).toBe(200);
    });

    it('puts the owner of an email before an old account using it as a username', async () => {
      await createTestUser({ username: 'owner@example.com', rawPassword: 'AttackPass1' });
      const { user: owner } = await createTestUser({ email: 'owner@example.com', rawPassword: 'SecurePass123' });
      expect((await signIn('owner@example.com')).body.user.id).toBe(owner.id);
      expect((await signIn('owner@example.com', 'AttackPass1')).status).toBe(401);
    });

    it('lets older accounts whose names differ by capitals both sign in', async () => {
      const { user: a } = await createTestUser({ username: 'Kofi', rawPassword: 'FirstPass1' });
      const { user: b } = await createTestUser({ username: 'kofi', rawPassword: 'OtherPass1' });
      expect((await signIn('Kofi', 'FirstPass1')).body.user.id).toBe(a.id);
      expect((await signIn('kofi', 'OtherPass1')).body.user.id).toBe(b.id);
    });

    it('accepts only plain text when signing in', async () => {
      await createTestUser({ username: 'victim', rawPassword: 'SecurePass123' });
      expect((await signIn({ startsWith: 'vic' })).status).toBe(400);
      expect((await signIn('victim', { a: 1 })).status).toBe(400);
    });

    it('keeps internal details out of errors', async () => {
      const res = await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{bad');
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ message: 'That request could not be read.' });
    });
  });
});
