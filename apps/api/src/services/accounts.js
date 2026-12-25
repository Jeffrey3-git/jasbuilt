import { prisma } from '../prisma/client.js';

const text = (value) => (typeof value === 'string' ? value.trim() : '');

// 3 to 20 characters, one word, starting and ending with a letter or number
const USERNAME = /^[a-z0-9](?:[a-z0-9._-]{1,18})[a-z0-9]$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RESERVED = ['admin', 'administrator', 'moderator', 'mod', 'support', 'help', 'security', 'staff', 'official', 'root', 'system', 'jasbuilt'];
const COMMON_PASSWORDS = ['password', 'password1', 'password123', '12345678', '123456789', '1234567890', 'qwerty123', 'qwertyuiop', '11111111', 'iloveyou', 'jasbuilt'];

const MIN_PASSWORD = 8;
const MAX_PASSWORD_BYTES = 72; // bcrypt ignores anything after this

/** Checks a sign-up. Returns { data } or { message } saying what to fix. */
export const readSignUp = (body) => {
  const data = {
    name: text(body?.name),
    username: text(body?.username),
    email: text(body?.email).toLowerCase(),
    school: text(body?.school),
    password: typeof body?.password === 'string' ? body.password : ''
  };
  if (Object.values(data).some((value) => !value)) return { message: 'All fields are required.' };
  if (data.name.length > 60) return { message: 'Keep your name under 60 characters.' };
  if (data.school.length > 60) return { message: 'Choose your school from the list.' };

  if (!USERNAME.test(data.username)) {
    return {
      message:
        'Usernames are one word of 3 to 20 letters and numbers. You can use . _ and - inside, but not at the start or end.'
    };
  }
  // Ignores symbols, so "jas.built" can't pose as the site either
  if (RESERVED.includes(data.username.toLowerCase().replace(/[._-]/g, ''))) {
    return { message: 'That username is reserved. Please choose another.' };
  }
  if (data.email.length > 254 || !EMAIL.test(data.email)) return { message: 'Enter a valid email address.' };

  const password = data.password.toLowerCase();
  if (data.password.length < MIN_PASSWORD) return { message: `Use at least ${MIN_PASSWORD} characters for your password.` };
  if (Buffer.byteLength(data.password) > MAX_PASSWORD_BYTES) return { message: 'That password is too long. Keep it under 72 characters.' };
  if (COMMON_PASSWORDS.includes(password) || [data.username.toLowerCase(), data.email].includes(password)) {
    return { message: 'That password is too easy to guess. Please choose another.' };
  }
  return { data };
};

/** True when the email or username belongs to someone, whatever the capital letters. */
export const isTaken = async ({ email, username }) => {
  const rows = await prisma.$queryRaw`
    SELECT 1 FROM "User"
    WHERE lower("email") = lower(${email}) OR lower("username") = lower(${username})
    LIMIT 1`;
  return rows.length > 0;
};

/**
 * Finds who is signing in. An email always wins, so nobody can get in the way of
 * an account by using its email as their username. Exact capitals win next, for
 * older accounts whose names differ only by them.
 */
export const findAccount = async (emailOrUsername) => {
  const value = text(emailOrUsername);
  const [match] = await prisma.$queryRaw`
    SELECT "id" FROM "User"
    WHERE lower("email") = lower(${value}) OR lower("username") = lower(${value})
    ORDER BY ("email" = ${value}) DESC, (lower("email") = lower(${value})) DESC, ("username" = ${value}) DESC
    LIMIT 1`;
  return match ? prisma.user.findUnique({ where: { id: match.id } }) : null;
};
