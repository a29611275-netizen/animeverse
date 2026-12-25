import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { config, ROOT_DIR } from './config.js';
import authRoutes from './routes/auth.js';
import characterRoutes from './routes/characters.js';
import communityRoutes from './routes/communities.js';
import groupRoutes from './routes/groups.js';
import userRoutes from './routes/users.js';
import uploadRoutes from './routes/uploads.js';
import adminRoutes from './routes/admin.js';

export function createApp() {
  const app = express();

  app.use(express.json({ limit: '6mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Serve uploaded character images and user media
  app.use('/uploads', express.static(config.uploadDir));

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'AnimeVerse API', timestamp: new Date().toISOString() });
  });

  // API Routes
  app.use('/api/auth', authRoutes);
  app.use('/api/characters', characterRoutes);
  app.use('/api/communities', communityRoutes);
  app.use('/api/groups', groupRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/uploads', uploadRoutes);
  app.use('/api/admin', adminRoutes);

  // Serve built React SPA in production
  const distDir = path.join(ROOT_DIR, 'dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get(/^(?!\/api|\/uploads|\/ws).*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.use((err, _req, res, _next) => {
    console.error('Unhandled server error:', err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}
