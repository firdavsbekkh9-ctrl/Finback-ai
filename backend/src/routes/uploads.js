
import { Router } from 'express';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { authRequired } from '../middleware/auth.js';

const router = Router();

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const uploadDir = path.resolve(currentDir, '../../uploads');

fs.mkdirSync(uploadDir, { recursive: true });

const allowedTypes = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp'
};

const storage = multer.diskStorage({
  destination: (req, file, callback) => {
    callback(null, uploadDir);
  },

  filename: (req, file, callback) => {
    const extension = allowedTypes[file.mimetype];

    callback(null, `${randomUUID()}${extension}`);
  }
});

const upload = multer({
  storage,

  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1
  },

  fileFilter: (req, file, callback) => {
    if (!allowedTypes[file.mimetype]) {
      return callback(
        new Error('Faqat JPG, PNG va WEBP rasmlariga ruxsat beriladi.')
      );
    }

    callback(null, true);
  }
});

router.post('/image', authRequired, (req, res) => {
  upload.single('image')(req, res, error => {
    if (error) {
      const message = error.code === 'LIMIT_FILE_SIZE'
        ? 'Rasm hajmi 5 MB dan oshmasligi kerak.'
        : error.message || 'Rasm yuklanmadi.';

      return res.status(400).json({
        success: false,
        message
      });
    }

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'Rasm tanlanmagan.'
      });
    }

    res.status(201).json({
      success: true,
      imageUrl: `/uploads/${req.file.filename}`
    });
  });
});

export default router;
