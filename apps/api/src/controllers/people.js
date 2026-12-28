import { prisma } from '../prisma/client.js';
import { visible } from '../prisma/visibility.js';
import { uniqueNames } from '../services/lists.js';

const PAGE_SIZE = 24;
const MAX_SKILLS = 10;
const MAX_SKILL_LENGTH = 30;
const MAX_BIO = 160;
const details = { bio: true, skills: true, openToTeam: true, listed: true };

/** What someone has done here: projects shipped, and reviews that builders marked as helpful. */
export const trackRecord = {
  select: {
    projects: { where: visible },
    comments: { where: { ...visible, helpfulAt: { not: null }, project: visible } }
  }
};

// Prisma can't search inside a list without matching capitals
const idsBySkill = async (q) => {
  const rows = await prisma.$queryRaw`
    SELECT id FROM "User"
    WHERE listed AND EXISTS (SELECT 1 FROM unnest(skills) AS skill WHERE position(lower(${q}) IN lower(skill)) > 0)`;
  return rows.map((row) => row.id);
};

// GET /api/users?q=&school=&open=1&page= — people who chose to be listed, for signed-in students only
export const getPeople = async (req, res, next) => {
  try {
    const text = (value) => (typeof value === 'string' ? value.trim().slice(0, 60) : '');
    const q = text(req.query.q).replace(/^@/, '');
    const literal = q.replace(/[\\%_]/g, '\\$&'); // These mean "anything" in a search otherwise
    const school = text(req.query.school);
    const page = Math.min(Math.max(Number.parseInt(req.query.page, 10) || 1, 1), 1000);

    const people = await prisma.user.findMany({
      where: {
        listed: true,
        suspendedAt: null,
        ...(school && { school }),
        ...(req.query.open === '1' && { openToTeam: true }),
        ...(q && {
          OR: [
            { name: { contains: literal, mode: 'insensitive' } },
            { username: { contains: literal, mode: 'insensitive' } },
            { id: { in: await idsBySkill(q) } }
          ]
        })
      },
      // People with something to show come first
      orderBy: [{ projects: { _count: 'desc' } }, { createdAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE + 1, // One extra tells us whether there is another page
      select: {
        id: true, username: true, name: true, school: true, avatarUrl: true,
        bio: true, skills: true, openToTeam: true, _count: trackRecord
      }
    });
    res.json({ people: people.slice(0, PAGE_SIZE), hasMore: people.length > PAGE_SIZE });
  } catch (error) {
    next(error);
  }
};

// GET /api/users/me/details
export const getMyDetails = async (req, res, next) => {
  try {
    res.json(await prisma.user.findUnique({ where: { id: req.user.id }, select: details }));
  } catch (error) {
    next(error);
  }
};

// PUT /api/users/me/details — body: { bio, skills, openToTeam, listed }
export const updateMyDetails = async (req, res, next) => {
  try {
    const body = req.body ?? {};
    const data = {
      bio: (typeof body.bio === 'string' && body.bio.replace(/\s+/g, ' ').trim()) || null,
      skills: uniqueNames(body.skills),
      openToTeam: body.openToTeam === true,
      listed: body.listed === true
    };
    if (data.bio?.length > MAX_BIO) return res.status(400).json({ message: `Keep your intro to ${MAX_BIO} characters.` });
    if (data.skills.length > MAX_SKILLS || data.skills.some((skill) => skill.length > MAX_SKILL_LENGTH)) {
      return res.status(400).json({ message: `Add up to ${MAX_SKILLS} skills of up to ${MAX_SKILL_LENGTH} characters each.` });
    }
    if (data.listed && !data.skills.length) {
      return res.status(400).json({ message: 'Add at least one skill to appear on the People page.' });
    }
    res.json(await prisma.user.update({ where: { id: req.user.id }, data, select: details }));
  } catch (error) {
    next(error);
  }
};
