import { v2 as cloudinary } from 'cloudinary';

// One image per user, stored under their id: a new upload replaces the old
// file instead of leaving it behind. The URL's version number changes each time,
// so browsers never show a stale picture.
const FOLDER = 'jasbuilt_avatars';

/** Stores a square 400px version and resolves to its URL. */
export const saveAvatar = (userId, buffer) =>
  new Promise((resolve, reject) => {
    cloudinary.uploader
      .upload_stream(
        {
          folder: FOLDER,
          public_id: userId,
          overwrite: true,
          invalidate: true,
          resource_type: 'image',
          allowed_formats: ['jpg', 'png', 'webp'], // Checked against the real file, not its name
          transformation: [{ width: 400, height: 400, crop: 'fill', gravity: 'auto' }]
        },
        (error, result) => (error ? reject(error) : resolve(result.secure_url))
      )
      .end(buffer);
  });

export const deleteAvatar = (userId) =>
  cloudinary.uploader.destroy(`${FOLDER}/${userId}`, { invalidate: true });
