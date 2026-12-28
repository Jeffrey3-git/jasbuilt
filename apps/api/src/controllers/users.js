import { prisma } from '../prisma/client.js';
import { viewerUpvote } from '../prisma/viewerUpvote.js';
import { publicCounts, visible } from '../prisma/visibility.js';
import { trackRecord } from './people.js';
import { deleteAvatar, saveAvatar } from '../services/avatars.js';

/**
 * @route   GET /api/users/profile/:username
 * @desc    Fetch a student's profile and all their shipped builds
 * @access  Public
 */
export const getUserProfile = async (req, res, next) => {
  try {
    const { username } = req.params;

    const user = await prisma.user.findUnique({
      where: { username },
      select: {
        id: true,
        username: true,
        name: true,
        school: true,
        avatarUrl: true,
        bio: true,
        skills: true,
        openToTeam: true,
        _count: trackRecord,
        // Pull down all projects this specific user authored
        projects: {
          where: visible,
          include: {
            _count: publicCounts,
            ...viewerUpvote(req.viewerId)
          },
          orderBy: { createdAt: 'desc' }
        }
      }
    });

    if (!user) {
      return res.status(404).json({ message: 'Developer profile not found.' });
    }

    res.status(200).json(user);
  } catch (error) {
    next(error);
  }
};

/**
 * @route   PUT /api/users/me/avatar
 * @desc    Upload or replace your own profile photo
 * @access  Private
 */
export const updateAvatar = async (req, res, next) => {
  try {
    const avatarUrl = await saveAvatar(req.user.id, req.file.buffer);
    await prisma.user.update({ where: { id: req.user.id }, data: { avatarUrl } });
    res.json({ avatarUrl });
  } catch (error) {
    // Cloudinary answers 400 when the file isn't really an image it can read.
    if (error.http_code === 400) {
      return res.status(400).json({ message: "That file couldn't be read as a photo. Try another one." });
    }
    next(error);
  }
};

/** Clears a user's photo so their initials show again. */
const clearAvatar = (userIdFrom) => async (req, res, next) => {
  try {
    const id = userIdFrom(req);
    const { count } = await prisma.user.updateMany({ where: { id }, data: { avatarUrl: null } });
    if (!count) return res.status(404).json({ message: 'User not found.' });
    await deleteAvatar(id);
    res.json({ avatarUrl: null });
  } catch (error) {
    next(error);
  }
};

// DELETE /api/users/me/avatar
export const removeAvatar = clearAvatar((req) => req.user.id);
// DELETE /api/admin/users/:id/avatar
export const removeUserAvatar = clearAvatar((req) => req.params.id);
