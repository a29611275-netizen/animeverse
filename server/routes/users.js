import express from 'express';
import { getDb, serializeCharacter } from '../db.js';
import { authenticateOptional, requireAuth } from '../auth.js';

const router = express.Router();

// GET /api/users/me/dashboard
router.get('/me/dashboard', requireAuth, (req, res) => {
  const db = getDb();
  const uid = req.user.id;

  const favRows = db
    .prepare(
      `SELECT c.*
       FROM favourites f
       JOIN characters c ON f.character_id = c.id
       WHERE f.user_id = ? AND c.status = 'approved'
       ORDER BY f.created_at DESC`
    )
    .all(uid);
  const favSet = new Set(favRows.map((r) => r.id));
  const favourites = favRows.map((r) => serializeCharacter(r, favSet));

  const submissions = db
    .prepare('SELECT * FROM characters WHERE created_by = ? AND is_official = 0 ORDER BY created_at DESC')
    .all(uid)
    .map((r) => serializeCharacter(r, favSet));

  const communities = db
    .prepare(
      `SELECT cm.*, c.name as character_name, c.slug as character_slug, c.image_url as character_image, c.anime_title,
         (SELECT COUNT(*) FROM community_members m WHERE m.community_id = cm.id) as member_count
       FROM community_members cm_me
       JOIN communities cm ON cm_me.community_id = cm.id
       JOIN characters c ON cm.character_id = c.id
       WHERE cm_me.user_id = ?
       ORDER BY cm_me.joined_at DESC`
    )
    .all(uid);

  const groups = db
    .prepare(
      `SELECT g.*, gm.role as my_role, c.name as character_name, c.image_url as character_image,
         (SELECT COUNT(*) FROM group_members gm2 WHERE gm2.group_id = g.id) as member_count
       FROM group_members gm
       JOIN groups g ON gm.group_id = g.id
       LEFT JOIN characters c ON g.character_id = c.id
       WHERE gm.user_id = ?
       ORDER BY gm.joined_at DESC`
    )
    .all(uid)
    .map((g) => ({ ...g, is_public: Boolean(g.is_public) }));

  const posts = db
    .prepare(
      `SELECT p.*, cm.slug as community_slug, cm.name as community_name,
         (SELECT COUNT(*) FROM comments co WHERE co.post_id = p.id) as comments_count
       FROM posts p
       JOIN communities cm ON p.community_id = cm.id
       WHERE p.author_id = ?
       ORDER BY p.created_at DESC`
    )
    .all(uid);

  const blockedUsers = db
    .prepare(
      `SELECT u.id, u.username, u.avatar_url, ub.created_at as blocked_at
       FROM user_blocks ub JOIN users u ON ub.blocked_id = u.id
       WHERE ub.blocker_id = ?`
    )
    .all(uid);

  res.json({
    user: req.user,
    favourites,
    submissions,
    communities,
    groups,
    posts,
    blockedUsers,
  });
});

// POST /api/users/:id/block - Block or unblock a user
router.post('/:id/block', requireAuth, (req, res) => {
  const db = getDb();
  const targetId = Number(req.params.id);
  if (targetId === req.user.id) {
    return res.status(400).json({ error: 'You cannot block yourself.' });
  }
  const target = db.prepare('SELECT id, username FROM users WHERE id = ?').get(targetId);
  if (!target) return res.status(404).json({ error: 'User not found.' });

  const existing = db
    .prepare('SELECT 1 FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?')
    .get(req.user.id, targetId);

  if (existing) {
    db.prepare('DELETE FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?').run(
      req.user.id,
      targetId
    );
  } else {
    db.prepare('INSERT INTO user_blocks (blocker_id, blocked_id) VALUES (?, ?)').run(
      req.user.id,
      targetId
    );
  }

  res.json({ blocked: !existing, targetUsername: target.username });
});

// POST /api/users/reports - Submit moderation report
router.post('/reports', requireAuth, (req, res) => {
  const db = getDb();
  const { target_type, target_id, reason } = req.body || {};
  const allowed = ['post', 'comment', 'message', 'user', 'character'];
  if (!allowed.includes(target_type)) {
    return res.status(400).json({ error: 'Invalid report target type.' });
  }
  const cleanReason = String(reason || '').trim();
  if (cleanReason.length < 4 || cleanReason.length > 500) {
    return res.status(400).json({ error: 'Please explain the reason (4–500 characters).' });
  }

  const resInsert = db
    .prepare(
      `INSERT INTO reports (reporter_id, target_type, target_id, reason)
       VALUES (?, ?, ?, ?)`
    )
    .run(req.user.id, target_type, Number(target_id), cleanReason);

  res.status(201).json({
    id: Number(resInsert.lastInsertRowid),
    message: 'Report submitted to platform moderators.',
  });
});

// GET /api/users/:username - Public profile
router.get('/:username', authenticateOptional, (req, res) => {
  const db = getDb();
  const user = db
    .prepare(
      `SELECT id, username, role, avatar_url, bio, status, created_at
       FROM users WHERE username = ?`
    )
    .get(req.params.username);

  if (!user || user.status === 'banned') {
    return res.status(404).json({ error: 'User not found.' });
  }

  const favourites = db
    .prepare(
      `SELECT c.id, c.slug, c.name, c.anime_title, c.image_url, c.is_official
       FROM favourites f JOIN characters c ON f.character_id = c.id
       WHERE f.user_id = ? AND c.status = 'approved'
       LIMIT 12`
    )
    .all(user.id)
    .map((c) => ({ ...c, is_official: Boolean(c.is_official) }));

  const approvedCreations = db
    .prepare(
      `SELECT id, slug, name, anime_title, image_url, short_description, is_official
       FROM characters WHERE created_by = ? AND status = 'approved' AND is_official = 0`
    )
    .all(user.id)
    .map((c) => ({ ...c, is_official: Boolean(c.is_official) }));

  const recentPosts = db
    .prepare(
      `SELECT p.id, p.title, p.tag, p.created_at, cm.slug as community_slug, cm.name as community_name
       FROM posts p JOIN communities cm ON p.community_id = cm.id
       WHERE p.author_id = ? ORDER BY p.created_at DESC LIMIT 10`
    )
    .all(user.id);

  res.json({ user, favourites, approvedCreations, recentPosts });
});

export default router;
