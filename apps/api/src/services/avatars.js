import { deleteImage, uploadImage } from './images.js';

// One image per user, stored under their id: a new upload replaces the old
// file instead of leaving it behind. The URL's version number changes each time,
// so browsers never show a stale picture.
const FOLDER = 'jasbuilt_avatars';

/** Stores a square 400px version and resolves to its URL. */
export const saveAvatar = (userId, buffer) =>
  uploadImage(buffer, {
    folder: FOLDER,
    public_id: userId,
    overwrite: true,
    invalidate: true,
    transformation: [{ width: 400, height: 400, crop: 'fill', gravity: 'auto' }]
  });

export const deleteAvatar = (userId) => deleteImage(`${FOLDER}/${userId}`);
