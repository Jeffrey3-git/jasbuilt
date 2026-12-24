import { v2 as cloudinary } from 'cloudinary';
import { CloudinaryStorage } from 'multer-storage-cloudinary';
import multer from 'multer';
import dotenv from 'dotenv';

dotenv.config();

// Configure Cloudinary Credentials
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

// Configure Storage Engine Layout
const storage = new CloudinaryStorage({
  cloudinary: cloudinary,
  params: {
    folder: 'jasbuilt_project_screenshots', // Organized folder structure inside Cloudinary
    allowed_formats: ['jpg', 'jpeg', 'png', 'webp'], // Reject dangerous file formats at the gate
    transformation: [{ width: 1280, height: 720, crop: 'limit' }], // Industry optimization: resize screenshots automatically
  },
});

// Create the Multer upload instances
export const uploadImage = multer({ storage: storage });

const AVATAR_MAX_MB = 5;
const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: AVATAR_MAX_MB * 1024 * 1024, files: 1 },
  fileFilter: (req, file, done) => done(null, ['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)),
}).single('avatar');

/** Reads the photo into memory and answers bad uploads with a clear 400. */
export const readAvatar = (req, res, next) =>
  avatarUpload(req, res, (error) => {
    if (error?.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ message: `Choose a photo smaller than ${AVATAR_MAX_MB} MB.` });
    }
    if (error instanceof multer.MulterError || (!error && !req.file)) {
      return res.status(400).json({ message: 'Choose a JPG, PNG or WebP photo.' });
    }
    next(error);
  });
