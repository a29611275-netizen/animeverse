import express from 'express';
import { getDb } from '../db.js';
import { hashPassword, verifyPassword, signToken, requireAuth } from '../auth.js';

const router = express.Router();

router.post('/register', (req, res) => {
  const { username, email, password } = req.body || {};
  const cleanUser = String(username || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const pass = String(password || '');

  if (cleanUser.length < 3 || cleanUser.length > 24 || !/^[a-zA-Z0-9_]+$/.test(cleanUser)) {
    return res.status(400).json({
      error: 'Username must be 3–24 characters using letters, numbers, or underscores.',
    });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return res.status(400).json({ error: 'Please provide a valid email address.' });
  }
  if (pass.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
  }

  const db = getDb();
  const existing = db
    .prepare('SELECT id FROM users WHERE email = ? OR username = ?')
    .get(cleanEmail, cleanUser);
  if (existing) {
    return res.status(409).json({ error: 'Username or email is already taken.' });
  }

  const result = db
    .prepare(
      `INSERT INTO users (username, email, password_hash, role, status)
       VALUES (?, ?, ?, 'user', 'active')`
    )
    .run(cleanUser, cleanEmail, hashPassword(pass));

  const user = db
    .prepare('SELECT id, username, email, role, avatar_url, bio, status, created_at FROM users WHERE id = ?')
    .get(result.lastInsertRowid);

  const token = signToken({ userId: user.id });
  res.status(201).json({ token, user });
});

router.post('/login', (req, res) => {
  const { identifier, email, password } = req.body || {};
  const loginKey = String(identifier || email || '').trim();
  const pass = String(password || '');

  if (!loginKey || !pass) {
    return res.status(400).json({ error: 'Email/username and password are required.' });
  }

  const db = getDb();
  const userRow = db
    .prepare('SELECT * FROM users WHERE email = ? OR username = ?')
    .get(loginKey.toLowerCase(), loginKey);

  if (!userRow || !verifyPassword(pass, userRow.password_hash)) {
    return res.status(401).json({ error: 'Invalid credentials.' });
  }
  if (userRow.status === 'banned') {
    return res.status(403).json({ error: 'This account has been banned by an administrator.' });
  }
  if (userRow.status === 'suspended') {
    return res.status(403).json({ error: 'This account is currently suspended.' });
  }

  const { password_hash: _ph, ...user } = userRow;
  const token = signToken({ userId: user.id });
  res.json({ token, user });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

router.patch('/profile', requireAuth, (req, res) => {
  const { username, bio, avatar_url } = req.body || {};
  const db = getDb();

  let nextUsername = req.user.username;
  if (username !== undefined) {
    const clean = String(username).trim();
    if (clean.length < 3 || clean.length > 24 || !/^[a-zA-Z0-9_]+$/.test(clean)) {
      return res.status(400).json({
        error: 'Username must be 3–24 characters using letters, numbers, or underscores.',
      });
    }
    const conflict = db
      .prepare('SELECT id FROM users WHERE username = ? AND id != ?')
      .get(clean, req.user.id);
    if (conflict) {
      return res.status(409).json({ error: 'Username is already taken.' });
    }
    nextUsername = clean;
  }

  const nextBio = bio !== undefined ? String(bio).slice(0, 400) : req.user.bio;
  const nextAvatar =
    avatar_url !== undefined ? String(avatar_url).trim().slice(0, 500) : req.user.avatar_url;

  db.prepare('UPDATE users SET username = ?, bio = ?, avatar_url = ? WHERE id = ?').run(
    nextUsername,
    nextBio,
    nextAvatar,
    req.user.id
  );

  const updated = db
    .prepare('SELECT id, username, email, role, avatar_url, bio, status, created_at FROM users WHERE id = ?')
    .get(req.user.id);

  res.json({ user: updated });
});

export default router;
