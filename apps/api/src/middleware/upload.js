import multer from 'multer';

const MAX_MB = 5;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/**
 * Reads one image into memory and answers bad uploads with a clear 400. Nothing
 * is stored until the controller has checked the rest of the request.
 */
const readImage = (field, { optional = false } = {}) => {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_MB * 1024 * 1024, files: 1, fields: 20, fieldSize: 20 * 1024 },
    fileFilter: (req, file, done) => {
      const allowed = IMAGE_TYPES.includes(file.mimetype);
      if (!allowed) req.wrongFileType = true;
      done(null, allowed);
    }
  }).single(field);

  return (req, res, next) =>
    upload(req, res, (error) => {
      if (error?.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ message: `Choose an image smaller than ${MAX_MB} MB.` });
      }
      if (error instanceof multer.MulterError || (!error && !req.file && (!optional || req.wrongFileType))) {
        return res.status(400).json({ message: 'Choose a JPG, PNG or WebP image.' });
      }
      next(error);
    });
};

export const readAvatar = readImage('avatar');
export const readScreenshot = readImage('image');
export const readNewScreenshot = readImage('image', { optional: true }); // Editing keeps the old one by default
