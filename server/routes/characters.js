import express from 'express';
import { getDb, serializeCharacter, slugify } from '../db.js';
import { authenticateOptional, requireAuth } from '../auth.js';
import { generateCharacterSvg } from '../svgAvatar.js';
import { config } from '../config.js';
import fs from 'node:fs';
import path from 'node:path';

const router = express.Router();

function getUserFavSet(db, userId) {
  if (!userId) return null;
  const rows = db.prepare('SELECT character_id FROM favourites WHERE user_id = ?').all(userId);
  return new Set(rows.map((r) => r.character_id));
}

// GET /api/characters - Search, filter, sort, paginate
router.get('/', authenticateOptional, (req, res) => {
  const db = getDb();
  const {
    q = '',
    anime = '',
    category = '',
    gender = '',
    role = '',
    origin = 'all',
    sort = 'popularity',
    featured = '',
    trending = '',
    page = '1',
    limit = '12',
  } = req.query;

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 12));
  const offset = (pageNum - 1) * limitNum;

  const where = [`c.status = 'approved'`];
  const params = [];

  const search = String(q).trim();
  if (search) {
    const like = `%${search}%`;
    where.push(
      `(c.name LIKE ? OR c.anime_title LIKE ? OR c.gender LIKE ? OR c.role_type LIKE ? OR c.powers_abilities LIKE ? OR c.skills LIKE ? OR c.short_description LIKE ? OR c.category LIKE ?)`
    );
    params.push(like, like, like, like, like, like, like, like);
  }

  if (anime && anime !== 'all') {
    where.push('c.anime_title = ?');
    params.push(anime);
  }

  if (category && category !== 'all') {
    where.push('c.category = ?');
    params.push(category);
  }

  if (gender && gender !== 'all') {
    where.push('LOWER(c.gender) = LOWER(?)');
    params.push(gender);
  }

  if (role && role !== 'all') {
    where.push('LOWER(c.role_type) = LOWER(?)');
    params.push(role);
  }

  if (origin === 'official') {
    where.push('c.is_official = 1');
  } else if (origin === 'original') {
    where.push('c.is_official = 0');
  }

  if (featured === '1' || featured === 'true') {
    where.push('c.is_featured = 1');
  }
  if (trending === '1' || trending === 'true') {
    where.push('c.is_trending = 1');
  }

  const whereSql = `WHERE ${where.join(' AND ')}`;

  let orderSql = 'ORDER BY c.popularity DESC, c.id ASC';
  if (sort === 'recent') {
    orderSql = 'ORDER BY c.created_at DESC, c.id DESC';
  } else if (sort === 'name') {
    orderSql = 'ORDER BY c.name ASC';
  }

  const totalRow = db
    .prepare(`SELECT COUNT(*) as total FROM characters c ${whereSql}`)
    .get(...params);

  const rows = db
    .prepare(
      `SELECT c.*, u.username as creator_username
       FROM characters c
       LEFT JOIN users u ON c.created_by = u.id
       ${whereSql}
       ${orderSql}
       LIMIT ? OFFSET ?`
    )
    .all(...params, limitNum, offset);

  // Record search query if non-empty and user/visitor present
  const visitorId = req.headers['x-visitor-id'] ? String(req.headers['x-visitor-id']).slice(0, 80) : null;
  if (search.length >= 2 && (req.user || visitorId)) {
    const firstMatchId = rows[0]?.id || null;
    db.prepare(
      `INSERT INTO recent_searches (user_id, visitor_id, query, character_id)
       VALUES (?, ?, ?, ?)`
    ).run(req.user?.id || null, req.user ? null : visitorId, search.slice(0, 80), firstMatchId);
  }

  const favSet = getUserFavSet(db, req.user?.id);
  const characters = rows.map((r) => serializeCharacter(r, favSet));

  res.json({
    characters,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total: totalRow.total,
      totalPages: Math.max(1, Math.ceil(totalRow.total / limitNum)),
    },
  });
});

// GET /api/characters/filters/meta - Distinct filter options
router.get('/filters/meta', (_req, res) => {
  const db = getDb();
  const animes = db
    .prepare(
      `SELECT anime_title, COUNT(*) as count
       FROM characters WHERE status = 'approved'
       GROUP BY anime_title ORDER BY count DESC, anime_title ASC`
    )
    .all();
  const categories = db
    .prepare(
      `SELECT DISTINCT category FROM characters WHERE status = 'approved' ORDER BY category ASC`
    )
    .all()
    .map((r) => r.category);
  const roles = db
    .prepare(
      `SELECT DISTINCT role_type FROM characters WHERE status = 'approved' ORDER BY role_type ASC`
    )
    .all()
    .map((r) => r.role_type);
  const genders = db
    .prepare(
      `SELECT DISTINCT gender FROM characters WHERE status = 'approved' ORDER BY gender ASC`
    )
    .all()
    .map((r) => r.gender);

  res.json({ animes, categories, roles, genders });
});

// GET /api/characters/suggestions - Autocomplete + recently searched characters
router.get('/suggestions', authenticateOptional, (req, res) => {
  const db = getDb();
  const q = String(req.query.q || '').trim();
  const visitorId = req.headers['x-visitor-id'] ? String(req.headers['x-visitor-id']).slice(0, 80) : null;

  let suggestions = [];
  if (q.length >= 1) {
    const like = `%${q}%`;
    suggestions = db
      .prepare(
        `SELECT id, slug, name, anime_title, image_url, role_type, is_official
         FROM characters
         WHERE status = 'approved'
           AND (name LIKE ? OR anime_title LIKE ? OR powers_abilities LIKE ? OR role_type LIKE ?)
         ORDER BY popularity DESC
         LIMIT 8`
      )
      .all(like, like, like, like)
      .map((r) => ({ ...r, is_official: Boolean(r.is_official) }));
  }

  let recent = [];
  if (req.user) {
    recent = db
      .prepare(
        `SELECT rs.query, c.id, c.slug, c.name, c.anime_title, c.image_url, MAX(rs.created_at) as last_at
         FROM recent_searches rs
         LEFT JOIN characters c ON rs.character_id = c.id
         WHERE rs.user_id = ?
         GROUP BY rs.query
         ORDER BY last_at DESC
         LIMIT 6`
      )
      .all(req.user.id);
  } else if (visitorId) {
    recent = db
      .prepare(
        `SELECT rs.query, c.id, c.slug, c.name, c.anime_title, c.image_url, MAX(rs.created_at) as last_at
         FROM recent_searches rs
         LEFT JOIN characters c ON rs.character_id = c.id
         WHERE rs.visitor_id = ?
         GROUP BY rs.query
         ORDER BY last_at DESC
         LIMIT 6`
      )
      .all(visitorId);
  }

  res.json({ suggestions, recent });
});

// GET /api/characters/anime - Anime Database overview with rosters
router.get('/anime', authenticateOptional, (req, res) => {
  const db = getDb();
  const series = db
    .prepare(
      `SELECT a.*, COUNT(c.id) as character_count
       FROM anime_series a
       LEFT JOIN characters c ON (c.anime_id = a.id OR c.anime_title = a.title) AND c.status = 'approved'
       GROUP BY a.id
       ORDER BY a.popularity_score DESC, a.title ASC`
    )
    .all();

  const favSet = getUserFavSet(db, req.user?.id);
  const allApproved = db
    .prepare(
      `SELECT * FROM characters WHERE status = 'approved' ORDER BY popularity DESC, name ASC`
    )
    .all()
    .map((r) => serializeCharacter(r, favSet));

  const byAnime = new Map();
  for (const ch of allApproved) {
    if (!byAnime.has(ch.anime_title)) byAnime.set(ch.anime_title, []);
    byAnime.get(ch.anime_title).push(ch);
  }

  const enrichedSeries = series.map((s) => ({
    ...s,
    characters: byAnime.get(s.title) || [],
  }));

  // Also include original/extra universes not in anime_series
  const knownTitles = new Set(series.map((s) => s.title));
  const otherUniverses = [];
  for (const [title, chars] of byAnime.entries()) {
    if (!knownTitles.has(title)) {
      otherUniverses.push({
        id: `custom-${slugify(title)}`,
        slug: slugify(title),
        title,
        synopsis: 'Original & community-expanded anime universe on AnimeVerse.',
        genre: 'Community Universe',
        studio: 'Fan Creators',
        release_year: new Date().getFullYear(),
        cover_image: chars[0]?.image_url || '',
        popularity_score: 70,
        character_count: chars.length,
        characters: chars,
      });
    }
  }

  res.json({ anime: [...enrichedSeries, ...otherUniverses] });
});

// POST /api/characters/submit - Custom Character Creation (goes to pending admin queue!)
router.post('/submit', requireAuth, (req, res) => {
  const db = getDb();
  const {
    name,
    anime_title,
    image_url,
    short_description,
    full_biography,
    age,
    gender,
    birthday,
    personality,
    appearance,
    powers_abilities,
    skills,
    backstory,
    relationships,
    interesting_facts,
    quotes,
    role_type,
    category,
  } = req.body || {};

  const cleanName = String(name || '').trim();
  const cleanAnime = String(anime_title || '').trim();
  const cleanBio = String(full_biography || '').trim();
  const cleanShort =
    String(short_description || '').trim() || cleanBio.slice(0, 140) + (cleanBio.length > 140 ? '...' : '');

  if (cleanName.length < 2 || cleanName.length > 80) {
    return res.status(400).json({ error: 'Character name must be between 2 and 80 characters.' });
  }
  if (cleanAnime.length < 2 || cleanAnime.length > 100) {
    return res.status(400).json({ error: 'Anime or universe name is required.' });
  }
  if (cleanBio.length < 20) {
    return res.status(400).json({ error: 'Please write a biography of at least 20 characters.' });
  }

  let baseSlug = slugify(cleanName) || `oc-${Date.now()}`;
  let uniqueSlug = baseSlug;
  let counter = 2;
  while (db.prepare('SELECT id FROM characters WHERE slug = ?').get(uniqueSlug)) {
    uniqueSlug = `${baseSlug}-${counter++}`;
  }

  let finalImage = String(image_url || '').trim();
  if (!finalImage) {
    const svgDir = path.join(config.uploadDir, 'characters');
    fs.mkdirSync(svgDir, { recursive: true });
    const file = `${uniqueSlug}.svg`;
    fs.writeFileSync(path.join(svgDir, file), generateCharacterSvg(cleanName, cleanAnime), 'utf8');
    finalImage = `/uploads/characters/${file}`;
  }

  const normalizeList = (val) => {
    if (Array.isArray(val)) return val.map((x) => String(x).trim()).filter(Boolean);
    if (typeof val === 'string') {
      return val
        .split(/[\n,]/)
        .map((x) => x.trim())
        .filter(Boolean);
    }
    return [];
  };

  const result = db
    .prepare(
      `INSERT INTO characters (
        slug, name, anime_title, image_url, short_description, full_biography,
        age, gender, birthday, personality, appearance, powers_abilities, skills,
        backstory, relationships, interesting_facts, quotes, role_type, category,
        popularity, is_featured, is_trending, is_official, status, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 50, 0, 0, 0, 'pending', ?)`
    )
    .run(
      uniqueSlug,
      cleanName,
      cleanAnime,
      finalImage,
      cleanShort,
      cleanBio,
      String(age || 'Unknown').trim(),
      String(gender || 'Unknown').trim(),
      String(birthday || 'Unknown').trim(),
      String(personality || '').trim(),
      String(appearance || '').trim(),
      JSON.stringify(normalizeList(powers_abilities)),
      JSON.stringify(normalizeList(skills)),
      String(backstory || '').trim(),
      JSON.stringify(Array.isArray(relationships) ? relationships : []),
      JSON.stringify(normalizeList(interesting_facts)),
      JSON.stringify(normalizeList(quotes)),
      String(role_type || 'Original Hero').trim(),
      String(category || 'Original').trim(),
      req.user.id
    );

  const created = db.prepare('SELECT * FROM characters WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json({
    message: 'Character submitted to the Admin Approval Queue!',
    character: serializeCharacter(created),
  });
});

// GET /api/characters/:slugOrId - Full profile + community info
router.get('/:slugOrId', authenticateOptional, (req, res) => {
  const db = getDb();
  const key = req.params.slugOrId;
  const isNumeric = /^\d+$/.test(key);
  const row = db
    .prepare(
      `SELECT c.*, u.username as creator_username
       FROM characters c
       LEFT JOIN users u ON c.created_by = u.id
       WHERE ${isNumeric ? 'c.id = ?' : 'c.slug = ?'}`
    )
    .get(isNumeric ? Number(key) : key);

  if (!row) {
    return res.status(404).json({ error: 'Character not found.' });
  }

  // Pending/rejected characters are only visible to their creator or admins
  if (row.status !== 'approved') {
    const isOwner = req.user && req.user.id === row.created_by;
    const isAdmin = req.user && req.user.role === 'admin';
    if (!isOwner && !isAdmin) {
      return res.status(404).json({ error: 'Character not found.' });
    }
  }

  // Record character click into recent_searches if logged in or visitor header sent
  const visitorId = req.headers['x-visitor-id'] ? String(req.headers['x-visitor-id']).slice(0, 80) : null;
  if (row.status === 'approved' && (req.user || visitorId)) {
    db.prepare(
      `INSERT INTO recent_searches (user_id, visitor_id, query, character_id)
       VALUES (?, ?, ?, ?)`
    ).run(req.user?.id || null, req.user ? null : visitorId, row.name, row.id);
  }

  const favSet = getUserFavSet(db, req.user?.id);
  const community = db
    .prepare(
      `SELECT cm.*,
         (SELECT COUNT(*) FROM community_members m WHERE m.community_id = cm.id) as member_count,
         (SELECT COUNT(*) FROM posts p WHERE p.community_id = cm.id) as post_count
       FROM communities cm WHERE cm.character_id = ?`
    )
    .get(row.id);

  const relatedGroups = db
    .prepare(
      `SELECT id, name, description, is_public,
         (SELECT COUNT(*) FROM group_members gm WHERE gm.group_id = groups.id) as member_count
       FROM groups WHERE character_id = ? AND is_public = 1`
    )
    .all(row.id);

  const favCount = db
    .prepare('SELECT COUNT(*) as c FROM favourites WHERE character_id = ?')
    .get(row.id).c;

  res.json({
    character: {
      ...serializeCharacter(row, favSet),
      favourites_count: favCount,
    },
    community: community || null,
    relatedGroups,
  });
});

// POST /api/characters/:id/favourite - Toggle favourite
router.post('/:id/favourite', requireAuth, (req, res) => {
  const db = getDb();
  const charId = Number(req.params.id);
  const ch = db.prepare(`SELECT id FROM characters WHERE id = ? AND status = 'approved'`).get(charId);
  if (!ch) {
    return res.status(404).json({ error: 'Character not found.' });
  }

  const existing = db
    .prepare('SELECT 1 FROM favourites WHERE user_id = ? AND character_id = ?')
    .get(req.user.id, charId);

  if (existing) {
    db.prepare('DELETE FROM favourites WHERE user_id = ? AND character_id = ?').run(req.user.id, charId);
  } else {
    db.prepare('INSERT INTO favourites (user_id, character_id) VALUES (?, ?)').run(req.user.id, charId);
  }

  const count = db.prepare('SELECT COUNT(*) as c FROM favourites WHERE character_id = ?').get(charId).c;
  res.json({ favourited: !existing, favourites_count: count });
});

export default router;
