import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from '../config.js';
import { requireAuth } from '../auth.js';

const router = express.Router();

const MIME_TO_EXT = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

router.post('/', requireAuth, (req, res) => {
  const { dataUrl } = req.body || {};
  if (!dataUrl || typeof dataUrl !== 'string') {
    return res.status(400).json({ error: 'Missing image dataUrl.' });
  }

  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    return res.status(400).json({
      error: 'Unsupported image format. Allowed: PNG, JPG, WEBP, GIF.',
    });
  }

  const [, mimeType, b64] = match;
  const buffer = Buffer.from(b64, 'base64');
  if (buffer.length === 0 || buffer.length > 4 * 1024 * 1024) {
    return res.status(400).json({ error: 'Image must be smaller than 4 MB.' });
  }

  const ext = MIME_TO_EXT[mimeType] || '.png';
  const filename = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
  const outDir = path.join(config.uploadDir, 'user-media');
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, filename), buffer);

  res.status(201).json({ url: `/uploads/user-media/${filename}` });
});

export default router;
