import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { getDb, serializeCharacter, slugify } from '../db.js';
import { requireAuth, requireAdmin } from '../auth.js';
import { config } from '../config.js';
import { generateCharacterSvg } from '../svgAvatar.js';

const router = express.Router();

// Enforce authentication + database-verified admin role on ALL admin routes
router.use(requireAuth, requireAdmin);

function ensureCommunityForCharacter(db, charId, charName, charSlug, animeTitle) {
  const existing = db.prepare('SELECT id FROM communities WHERE character_id = ?').get(charId);
  if (existing) return existing.id;
  const res = db
    .prepare(
      `INSERT INTO communities (character_id, slug, name, description)
       VALUES (?, ?, ?, ?)`
    )
    .run(
      charId,
      charSlug,
      `${charName} Community`,
      `Discuss ${charName}’s powers, lore theories, iconic battles, and favourite moments from ${animeTitle}.`
    );
  return Number(res.lastInsertRowid);
}

// GET /api/admin/stats
router.get('/stats', (_req, res) => {
  const db = getDb();
  res.json({
    stats: {
      totalUsers: db.prepare('SELECT COUNT(*) as c FROM users').get().c,
      activeUsers: db.prepare(`SELECT COUNT(*) as c FROM users WHERE status = 'active'`).get().c,
      officialCharacters: db
        .prepare(`SELECT COUNT(*) as c FROM characters WHERE is_official = 1 AND status = 'approved'`)
        .get().c,
      approvedOCs: db
        .prepare(`SELECT COUNT(*) as c FROM characters WHERE is_official = 0 AND status = 'approved'`)
        .get().c,
      pendingSubmissions: db
        .prepare(`SELECT COUNT(*) as c FROM characters WHERE status = 'pending'`)
        .get().c,
      totalPosts: db.prepare('SELECT COUNT(*) as c FROM posts').get().c,
      totalComments: db.prepare('SELECT COUNT(*) as c FROM comments').get().c,
      totalGroups: db.prepare('SELECT COUNT(*) as c FROM groups').get().c,
      openReports: db.prepare(`SELECT COUNT(*) as c FROM reports WHERE status = 'open'`).get().c,
    },
  });
});

// GET /api/admin/submissions - OC queue (pending, rejected, approved)
router.get('/submissions', (req, res) => {
  const db = getDb();
  const status = String(req.query.status || 'all');
  const where = status !== 'all' ? 'WHERE c.is_official = 0 AND c.status = ?' : 'WHERE c.is_official = 0';
  const params = status !== 'all' ? [status] : [];

  const rows = db
    .prepare(
      `SELECT c.*, u.username as creator_username, u.email as creator_email
       FROM characters c
       LEFT JOIN users u ON c.created_by = u.id
       ${where}
       ORDER BY CASE c.status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END, c.created_at DESC`
    )
    .all(...params);

  res.json({ submissions: rows.map((r) => serializeCharacter(r)) });
});

// POST /api/admin/submissions/:id/review - Approve, edit & publish, or reject
router.post('/submissions/:id/review', (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const { action, admin_notes = '', edits = null } = req.body || {};
  if (!['approve', 'reject'].includes(action)) {
    return res.status(400).json({ error: 'Action must be approve or reject.' });
  }

  const charRow = db.prepare('SELECT * FROM characters WHERE id = ?').get(id);
  if (!charRow) return res.status(404).json({ error: 'Submission not found.' });

  const nextStatus = action === 'approve' ? 'approved' : 'rejected';
  let name = charRow.name;
  let animeTitle = charRow.anime_title;
  let shortDesc = charRow.short_description;
  let fullBio = charRow.full_biography;
  let imageUrl = charRow.image_url;

  if (edits && typeof edits === 'object') {
    if (edits.name) name = String(edits.name).trim();
    if (edits.anime_title) animeTitle = String(edits.anime_title).trim();
    if (edits.short_description) shortDesc = String(edits.short_description).trim();
    if (edits.full_biography) fullBio = String(edits.full_biography).trim();
    if (edits.image_url) imageUrl = String(edits.image_url).trim();
  }

  db.prepare(
    `UPDATE characters
     SET name = ?, anime_title = ?, short_description = ?, full_biography = ?, image_url = ?,
         status = ?, admin_notes = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(name, animeTitle, shortDesc, fullBio, imageUrl, nextStatus, String(admin_notes || ''), id);

  if (nextStatus === 'approved') {
    ensureCommunityForCharacter(db, id, name, charRow.slug, animeTitle);
  }

  const updated = db.prepare('SELECT * FROM characters WHERE id = ?').get(id);
  res.json({ character: serializeCharacter(updated) });
});

// POST /api/admin/characters - Add official character
router.post('/characters', (req, res) => {
  const db = getDb();
  const body = req.body || {};
  const cleanName = String(body.name || '').trim();
  const cleanAnime = String(body.anime_title || '').trim();
  const cleanBio = String(body.full_biography || '').trim();
  if (!cleanName || !cleanAnime || !cleanBio) {
    return res.status(400).json({ error: 'Name, anime title, and full biography are required.' });
  }

  let baseSlug = slugify(cleanName) || `char-${Date.now()}`;
  let uniqueSlug = baseSlug;
  let c = 2;
  while (db.prepare('SELECT id FROM characters WHERE slug = ?').get(uniqueSlug)) {
    uniqueSlug = `${baseSlug}-${c++}`;
  }

  let imageUrl = String(body.image_url || '').trim();
  if (!imageUrl) {
    const svgDir = path.join(config.uploadDir, 'characters');
    fs.mkdirSync(svgDir, { recursive: true });
    const file = `${uniqueSlug}.svg`;
    fs.writeFileSync(path.join(svgDir, file), generateCharacterSvg(cleanName, cleanAnime), 'utf8');
    imageUrl = `/uploads/characters/${file}`;
  }

  const norm = (val) =>
    Array.isArray(val)
      ? val
      : String(val || '')
          .split(/[\n,]/)
          .map((s) => s.trim())
          .filter(Boolean);

  const animeRow = db.prepare('SELECT id FROM anime_series WHERE title = ?').get(cleanAnime);

  const resInsert = db
    .prepare(
      `INSERT INTO characters (
        slug, name, anime_id, anime_title, image_url, short_description, full_biography,
        age, gender, birthday, personality, appearance, powers_abilities, skills,
        backstory, relationships, interesting_facts, quotes, role_type, category,
        popularity, is_featured, is_trending, is_official, status, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved', ?)`
    )
    .run(
      uniqueSlug,
      cleanName,
      animeRow?.id || null,
      cleanAnime,
      imageUrl,
      String(body.short_description || cleanBio.slice(0, 140)).trim(),
      cleanBio,
      String(body.age || 'Unknown').trim(),
      String(body.gender || 'Unknown').trim(),
      String(body.birthday || 'Unknown').trim(),
      String(body.personality || '').trim(),
      String(body.appearance || '').trim(),
      JSON.stringify(norm(body.powers_abilities)),
      JSON.stringify(norm(body.skills)),
      String(body.backstory || '').trim(),
      JSON.stringify(Array.isArray(body.relationships) ? body.relationships : []),
      JSON.stringify(norm(body.interesting_facts)),
      JSON.stringify(norm(body.quotes)),
      String(body.role_type || 'Supporting').trim(),
      String(body.category || 'Shonen').trim(),
      Number(body.popularity) || 85,
      body.is_featured ? 1 : 0,
      body.is_trending ? 1 : 0,
      body.is_official === false ? 0 : 1,
      req.user.id
    );

  const charId = Number(resInsert.lastInsertRowid);
  ensureCommunityForCharacter(db, charId, cleanName, uniqueSlug, cleanAnime);
  const created = db.prepare('SELECT * FROM characters WHERE id = ?').get(charId);
  res.status(201).json({ character: serializeCharacter(created) });
});

// PUT /api/admin/characters/:id - Edit character bio/image/flags
router.put('/characters/:id', (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM characters WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Character not found.' });

  const b = req.body || {};
  const norm = (val, fallback) => {
    if (val === undefined) return fallback;
    if (Array.isArray(val)) return JSON.stringify(val);
    return JSON.stringify(
      String(val)
        .split(/[\n,]/)
        .map((s) => s.trim())
        .filter(Boolean)
    );
  };

  db.prepare(
    `UPDATE characters SET
      name = ?, anime_title = ?, image_url = ?, short_description = ?, full_biography = ?,
      age = ?, gender = ?, birthday = ?, personality = ?, appearance = ?,
      powers_abilities = ?, skills = ?, backstory = ?, quotes = ?,
      role_type = ?, category = ?, popularity = ?, is_featured = ?, is_trending = ?,
      is_official = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    b.name ?? existing.name,
    b.anime_title ?? existing.anime_title,
    b.image_url ?? existing.image_url,
    b.short_description ?? existing.short_description,
    b.full_biography ?? existing.full_biography,
    b.age ?? existing.age,
    b.gender ?? existing.gender,
    b.birthday ?? existing.birthday,
    b.personality ?? existing.personality,
    b.appearance ?? existing.appearance,
    norm(b.powers_abilities, existing.powers_abilities),
    norm(b.skills, existing.skills),
    b.backstory ?? existing.backstory,
    norm(b.quotes, existing.quotes),
    b.role_type ?? existing.role_type,
    b.category ?? existing.category,
    b.popularity !== undefined ? Number(b.popularity) : existing.popularity,
    b.is_featured !== undefined ? (b.is_featured ? 1 : 0) : existing.is_featured,
    b.is_trending !== undefined ? (b.is_trending ? 1 : 0) : existing.is_trending,
    b.is_official !== undefined ? (b.is_official ? 1 : 0) : existing.is_official,
    id
  );

  const updated = db.prepare('SELECT * FROM characters WHERE id = ?').get(id);
  res.json({ character: serializeCharacter(updated) });
});

// DELETE /api/admin/characters/:id
router.delete('/characters/:id', (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id FROM characters WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Character not found.' });
  db.prepare('DELETE FROM characters WHERE id = ?').run(id);
  res.json({ deleted: true });
});

// GET /api/admin/users
router.get('/users', (req, res) => {
  const db = getDb();
  const q = String(req.query.q || '').trim();
  const where = q ? 'WHERE username LIKE ? OR email LIKE ?' : '';
  const params = q ? [`%${q}%`, `%${q}%`] : [];
  const users = db
    .prepare(
      `SELECT id, username, email, role, status, avatar_url, created_at,
         (SELECT COUNT(*) FROM posts p WHERE p.author_id = users.id) as posts_count,
         (SELECT COUNT(*) FROM characters c WHERE c.created_by = users.id AND c.is_official = 0) as submissions_count
       FROM users ${where}
       ORDER BY created_at DESC`
    )
    .all(...params);
  res.json({ users });
});

// PATCH /api/admin/users/:id - Suspend, ban, activate, promote/demote
router.patch('/users/:id', (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const { status, role } = req.body || {};

  if (id === req.user.id && (status && status !== 'active')) {
    return res.status(400).json({ error: 'You cannot suspend or ban your own admin account.' });
  }
  if (id === req.user.id && role && role !== 'admin') {
    return res.status(400).json({ error: 'You cannot demote yourself.' });
  }

  const target = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!target) return res.status(404).json({ error: 'User not found.' });

  const nextStatus = ['active', 'suspended', 'banned'].includes(status) ? status : target.status;
  const nextRole = ['user', 'admin'].includes(role) ? role : target.role;

  db.prepare('UPDATE users SET status = ?, role = ? WHERE id = ?').run(nextStatus, nextRole, id);
  const updated = db
    .prepare('SELECT id, username, email, role, status, avatar_url, created_at FROM users WHERE id = ?')
    .get(id);
  res.json({ user: updated });
});

// GET /api/admin/reports
router.get('/reports', (_req, res) => {
  const db = getDb();
  const reports = db
    .prepare(
      `SELECT r.*, u.username as reporter_username
       FROM reports r
       JOIN users u ON r.reporter_id = u.id
       ORDER BY CASE r.status WHEN 'open' THEN 0 ELSE 1 END, r.created_at DESC`
    )
    .all()
    .map((rep) => {
      let preview = '';
      if (rep.target_type === 'post') {
        const p = db.prepare('SELECT title, content FROM posts WHERE id = ?').get(rep.target_id);
        preview = p ? `${p.title}: ${p.content.slice(0, 120)}` : '[Deleted post]';
      } else if (rep.target_type === 'comment') {
        const c = db.prepare('SELECT content FROM comments WHERE id = ?').get(rep.target_id);
        preview = c ? c.content.slice(0, 120) : '[Deleted comment]';
      } else if (rep.target_type === 'message') {
        const m = db.prepare('SELECT content FROM group_messages WHERE id = ?').get(rep.target_id);
        preview = m ? m.content.slice(0, 120) : '[Deleted message]';
      } else if (rep.target_type === 'user') {
        const usr = db.prepare('SELECT username FROM users WHERE id = ?').get(rep.target_id);
        preview = usr ? `@${usr.username}` : '[Deleted user]';
      } else if (rep.target_type === 'character') {
        const ch = db.prepare('SELECT name FROM characters WHERE id = ?').get(rep.target_id);
        preview = ch ? ch.name : '[Deleted character]';
      }
      return { ...rep, target_preview: preview };
    });

  res.json({ reports });
});

// PATCH /api/admin/reports/:id - Resolve/dismiss and optionally delete target content
router.patch('/reports/:id', (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const { status = 'resolved', deleteTarget = false } = req.body || {};
  if (!['resolved', 'dismissed'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status.' });
  }

  const rep = db.prepare('SELECT * FROM reports WHERE id = ?').get(id);
  if (!rep) return res.status(404).json({ error: 'Report not found.' });

  if (deleteTarget) {
    if (rep.target_type === 'post') db.prepare('DELETE FROM posts WHERE id = ?').run(rep.target_id);
    if (rep.target_type === 'comment') db.prepare('DELETE FROM comments WHERE id = ?').run(rep.target_id);
    if (rep.target_type === 'message') db.prepare('DELETE FROM group_messages WHERE id = ?').run(rep.target_id);
  }

  db.prepare('UPDATE reports SET status = ? WHERE id = ?').run(status, id);
  res.json({ updated: true });
});

// GET /api/admin/groups & DELETE /api/admin/groups/:id
router.get('/groups', (_req, res) => {
  const db = getDb();
  const groups = db
    .prepare(
      `SELECT g.*, u.username as owner_username, c.name as character_name,
         (SELECT COUNT(*) FROM group_members gm WHERE gm.group_id = g.id) as member_count,
         (SELECT COUNT(*) FROM group_messages m WHERE m.group_id = g.id) as message_count
       FROM groups g
       JOIN users u ON g.owner_id = u.id
       LEFT JOIN characters c ON g.character_id = c.id
       ORDER BY g.created_at DESC`
    )
    .all()
    .map((g) => ({ ...g, is_public: Boolean(g.is_public) }));
  res.json({ groups });
});

router.delete('/groups/:id', (req, res) => {
  const db = getDb();
  db.prepare('DELETE FROM groups WHERE id = ?').run(Number(req.params.id));
  res.json({ deleted: true });
});

// GET /api/admin/posts & DELETE /api/admin/posts/:id
router.get('/posts', (_req, res) => {
  const db = getDb();
  const posts = db
    .prepare(
      `SELECT p.*, u.username as author_username, cm.name as community_name,
         (SELECT COUNT(*) FROM comments co WHERE co.post_id = p.id) as comments_count
       FROM posts p
       JOIN users u ON p.author_id = u.id
       JOIN communities cm ON p.community_id = cm.id
       ORDER BY p.created_at DESC
       LIMIT 100`
    )
    .all();
  res.json({ posts });
});

router.delete('/posts/:id', (req, res) => {
  const db = getDb();
  db.prepare('DELETE FROM posts WHERE id = ?').run(Number(req.params.id));
  res.json({ deleted: true });
});

export default router;
