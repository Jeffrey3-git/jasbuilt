import { v2 as cloudinary } from 'cloudinary';
import dotenv from 'dotenv';

dotenv.config();

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

/** Uploads an image from memory and resolves to its URL. */
export const uploadImage = (buffer, options) =>
  new Promise((resolve, reject) => {
    cloudinary.uploader
      .upload_stream(
        {
          resource_type: 'image',
          allowed_formats: ['jpg', 'png', 'webp'], // Checked against the real file, not its name
          ...options
        },
        (error, result) => (error ? reject(error) : resolve(result.secure_url))
      )
      .end(buffer);
  });

export const deleteImage = (publicId) => cloudinary.uploader.destroy(publicId, { invalidate: true });

/** Stores a project screenshot, at most 1280 by 720. */
export const saveScreenshot = (buffer) =>
  uploadImage(buffer, {
    folder: 'jasbuilt_project_screenshots',
    transformation: [{ width: 1280, height: 720, crop: 'limit' }]
  });
