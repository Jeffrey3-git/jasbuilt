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

const SCREENSHOTS = 'jasbuilt_project_screenshots';

/** Stores a project screenshot, at most 1280 by 720. */
export const saveScreenshot = (buffer) =>
  uploadImage(buffer, {
    folder: SCREENSHOTS,
    transformation: [{ width: 1280, height: 720, crop: 'limit' }]
  });

/** Removes a screenshot nobody uses any more. A failure only leaves a spare file behind, so it is logged. */
export const deleteScreenshot = async (url) => {
  const [, publicId] = url.match(new RegExp(`/upload/v\\d+/(${SCREENSHOTS}/[^/.]+)\\.\\w+$`)) ?? [];
  if (!publicId) return;
  try {
    await deleteImage(publicId);
  } catch (error) {
    console.error('Could not delete a screenshot:', error.message);
  }
};
