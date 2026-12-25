import express from 'express';
import crypto from 'node:crypto';
import { getDb } from '../db.js';
import { authenticateOptional, requireAuth } from '../auth.js';
import { broadcastToChannel } from '../ws.js';

const router = express.Router();

function generateInviteCode() {
  return crypto.randomBytes(4).toString('hex').toUpperCase();
}

function getBlockedIds(db, userId) {
  if (!userId) return new Set();
  return new Set(
    db.prepare('SELECT blocked_id FROM user_blocks WHERE blocker_id = ?').all(userId).map((r) => r.blocked_id)
  );
}

// GET /api/groups - List public groups & user's joined groups
router.get('/', authenticateOptional, (req, res) => {
  const db = getDb();
  const q = String(req.query.q || '').trim();
  const like = `%${q}%`;

  const publicSql = q
    ? `AND (g.name LIKE ? OR g.description LIKE ? OR c.name LIKE ?)`
    : '';
  const params = q ? [like, like, like] : [];

  const publicGroups = db
    .prepare(
      `SELECT g.id, g.character_id, g.name, g.description, g.is_public, g.owner_id, g.created_at,
         c.name as character_name, c.slug as character_slug, c.image_url as character_image,
         u.username as owner_username,
         (SELECT COUNT(*) FROM group_members gm WHERE gm.group_id = g.id) as member_count
       FROM groups g
       LEFT JOIN characters c ON g.character_id = c.id
       JOIN users u ON g.owner_id = u.id
       WHERE g.is_public = 1 ${publicSql}
       ORDER BY member_count DESC, g.created_at DESC`
    )
    .all(...params)
    .map((g) => ({ ...g, is_public: Boolean(g.is_public) }));

  let myGroups = [];
  if (req.user) {
    myGroups = db
      .prepare(
        `SELECT g.*, gm.role as my_role,
           c.name as character_name, c.slug as character_slug, c.image_url as character_image,
           u.username as owner_username,
           (SELECT COUNT(*) FROM group_members gm2 WHERE gm2.group_id = g.id) as member_count
         FROM group_members gm
         JOIN groups g ON gm.group_id = g.id
         LEFT JOIN characters c ON g.character_id = c.id
         JOIN users u ON g.owner_id = u.id
         WHERE gm.user_id = ?
         ORDER BY g.created_at DESC`
      )
      .all(req.user.id)
      .map((g) => ({ ...g, is_public: Boolean(g.is_public) }));
  }

  res.json({ publicGroups, myGroups });
});

// POST /api/groups - Create a new group
router.post('/', requireAuth, (req, res) => {
  const db = getDb();
  const { name, description = '', character_id = null, is_public = true } = req.body || {};
  const cleanName = String(name || '').trim();
  if (cleanName.length < 3 || cleanName.length > 80) {
    return res.status(400).json({ error: 'Group name must be 3–80 characters.' });
  }

  let charId = null;
  if (character_id) {
    const ch = db.prepare(`SELECT id FROM characters WHERE id = ? AND status = 'approved'`).get(Number(character_id));
    if (!ch) return res.status(400).json({ error: 'Selected character not found.' });
    charId = ch.id;
  }

  let inviteCode = generateInviteCode();
  while (db.prepare('SELECT id FROM groups WHERE invite_code = ?').get(inviteCode)) {
    inviteCode = generateInviteCode();
  }

  const resInsert = db
    .prepare(
      `INSERT INTO groups (character_id, name, description, is_public, invite_code, owner_id)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(charId, cleanName, String(description).slice(0, 300), is_public ? 1 : 0, inviteCode, req.user.id);

  const groupId = Number(resInsert.lastInsertRowid);
  db.prepare('INSERT INTO group_members (group_id, user_id, role) VALUES (?, ?, ?)').run(
    groupId,
    req.user.id,
    'owner'
  );

  db.prepare('INSERT INTO group_messages (group_id, sender_id, content) VALUES (?, ?, ?)').run(
    groupId,
    req.user.id,
    `${req.user.username} created "${cleanName}". Share invite code ${inviteCode} to invite friends!`
  );

  const created = db
    .prepare(
      `SELECT g.*, c.name as character_name, c.image_url as character_image,
         (SELECT COUNT(*) FROM group_members gm WHERE gm.group_id = g.id) as member_count
       FROM groups g LEFT JOIN characters c ON g.character_id = c.id WHERE g.id = ?`
    )
    .get(groupId);

  res.status(201).json({ group: { ...created, is_public: Boolean(created.is_public), my_role: 'owner' } });
});

// POST /api/groups/join-code - Join group via unique invite code
router.post('/join-code', requireAuth, (req, res) => {
  const db = getDb();
  const code = String(req.body?.invite_code || '').trim().toUpperCase();
  if (!code) return res.status(400).json({ error: 'Invite code is required.' });

  const group = db.prepare('SELECT * FROM groups WHERE invite_code = ?').get(code);
  if (!group) return res.status(404).json({ error: 'No group matches that invitation code.' });

  const existing = db
    .prepare('SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?')
    .get(group.id, req.user.id);

  if (!existing) {
    db.prepare('INSERT INTO group_members (group_id, user_id, role) VALUES (?, ?, ?)').run(
      group.id,
      req.user.id,
      'member'
    );
    broadcastToChannel(`group:${group.id}`, {
      type: 'member:joined',
      groupId: group.id,
      user: { id: req.user.id, username: req.user.username },
    });
  }

  res.json({ joined: true, groupId: group.id, name: group.name });
});

// POST /api/groups/:id/join - Join public group
router.post('/:id/join', requireAuth, (req, res) => {
  const db = getDb();
  const groupId = Number(req.params.id);
  const group = db.prepare('SELECT * FROM groups WHERE id = ?').get(groupId);
  if (!group) return res.status(404).json({ error: 'Group not found.' });

  if (!group.is_public) {
    return res.status(403).json({ error: 'This is a private group. Enter an invitation code to join.' });
  }

  const existing = db
    .prepare('SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?')
    .get(groupId, req.user.id);

  if (!existing) {
    db.prepare('INSERT INTO group_members (group_id, user_id, role) VALUES (?, ?, ?)').run(
      groupId,
      req.user.id,
      'member'
    );
    broadcastToChannel(`group:${groupId}`, {
      type: 'member:joined',
      groupId,
      user: { id: req.user.id, username: req.user.username },
    });
  }

  res.json({ joined: true, groupId });
});

// POST /api/groups/:id/leave
router.post('/:id/leave', requireAuth, (req, res) => {
  const db = getDb();
  const groupId = Number(req.params.id);
  const group = db.prepare('SELECT * FROM groups WHERE id = ?').get(groupId);
  if (!group) return res.status(404).json({ error: 'Group not found.' });

  if (group.owner_id === req.user.id) {
    return res.status(400).json({ error: 'Group owner cannot leave without deleting or transferring the group.' });
  }

  db.prepare('DELETE FROM group_members WHERE group_id = ? AND user_id = ?').run(groupId, req.user.id);
  broadcastToChannel(`group:${groupId}`, {
    type: 'member:left',
    groupId,
    userId: req.user.id,
  });

  res.json({ left: true });
});

// GET /api/groups/:id - Group room details, members, and messages
router.get('/:id', requireAuth, (req, res) => {
  const db = getDb();
  const groupId = Number(req.params.id);
  const group = db
    .prepare(
      `SELECT g.*, c.name as character_name, c.slug as character_slug, c.image_url as character_image,
         u.username as owner_username
       FROM groups g
       LEFT JOIN characters c ON g.character_id = c.id
       JOIN users u ON g.owner_id = u.id
       WHERE g.id = ?`
    )
    .get(groupId);

  if (!group) return res.status(404).json({ error: 'Group not found.' });

  const membership = db
    .prepare('SELECT role FROM group_members WHERE group_id = ? AND user_id = ?')
    .get(groupId, req.user.id);

  if (!membership && req.user.role !== 'admin') {
    return res.status(403).json({
      error: group.is_public
        ? 'Join this public group first to view and send messages.'
        : 'Private group: invitation code required.',
    });
  }

  const members = db
    .prepare(
      `SELECT u.id, u.username, u.avatar_url, u.role as platform_role, gm.role as group_role, gm.joined_at
       FROM group_members gm
       JOIN users u ON gm.user_id = u.id
       WHERE gm.group_id = ? AND u.status != 'banned'
       ORDER BY CASE gm.role WHEN 'owner' THEN 0 WHEN 'moderator' THEN 1 ELSE 2 END, gm.joined_at ASC`
    )
    .all(groupId);

  const blocked = getBlockedIds(db, req.user.id);
  const messages = db
    .prepare(
      `SELECT m.*, u.username as sender_username, u.avatar_url as sender_avatar, u.role as sender_platform_role
       FROM group_messages m
       JOIN users u ON m.sender_id = u.id
       WHERE m.group_id = ? AND u.status != 'banned'
       ORDER BY m.created_at ASC, m.id ASC
       LIMIT 200`
    )
    .all(groupId)
    .filter((m) => !blocked.has(m.sender_id));

  res.json({
    group: {
      ...group,
      is_public: Boolean(group.is_public),
      my_role: membership?.role || (req.user.role === 'admin' ? 'admin' : null),
    },
    members,
    messages,
  });
});

// POST /api/groups/:id/messages - Send message + realtime WS push
router.post('/:id/messages', requireAuth, (req, res) => {
  const db = getDb();
  const groupId = Number(req.params.id);
  const { content = '', image_url = '' } = req.body || {};
  const cleanContent = String(content).trim();
  const cleanImg = String(image_url || '').trim();

  if (!cleanContent && !cleanImg) {
    return res.status(400).json({ error: 'Message text or image is required.' });
  }
  if (cleanContent.length > 2000) {
    return res.status(400).json({ error: 'Message too long (max 2000 chars).' });
  }

  const membership = db
    .prepare('SELECT role FROM group_members WHERE group_id = ? AND user_id = ?')
    .get(groupId, req.user.id);
  if (!membership && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'You must be a member of this group to send messages.' });
  }

  const resInsert = db
    .prepare(
      `INSERT INTO group_messages (group_id, sender_id, content, image_url)
       VALUES (?, ?, ?, ?)`
    )
    .run(groupId, req.user.id, cleanContent, cleanImg.slice(0, 500));

  const message = db
    .prepare(
      `SELECT m.*, u.username as sender_username, u.avatar_url as sender_avatar, u.role as sender_platform_role
       FROM group_messages m JOIN users u ON m.sender_id = u.id WHERE m.id = ?`
    )
    .get(resInsert.lastInsertRowid);

  broadcastToChannel(`group:${groupId}`, { type: 'message:created', groupId, message });

  res.status(201).json({ message });
});

// DELETE /api/groups/:id/messages/:msgId
router.delete('/:id/messages/:msgId', requireAuth, (req, res) => {
  const db = getDb();
  const groupId = Number(req.params.id);
  const msgId = Number(req.params.msgId);

  const msg = db
    .prepare('SELECT * FROM group_messages WHERE id = ? AND group_id = ?')
    .get(msgId, groupId);
  if (!msg) return res.status(404).json({ error: 'Message not found.' });

  const membership = db
    .prepare('SELECT role FROM group_members WHERE group_id = ? AND user_id = ?')
    .get(groupId, req.user.id);

  const canModerate =
    msg.sender_id === req.user.id ||
    req.user.role === 'admin' ||
    membership?.role === 'owner' ||
    membership?.role === 'moderator';

  if (!canModerate) {
    return res.status(403).json({ error: 'Not authorized to delete this message.' });
  }

  db.prepare('DELETE FROM group_messages WHERE id = ?').run(msgId);
  broadcastToChannel(`group:${groupId}`, { type: 'message:deleted', groupId, msgId });
  res.json({ deleted: true });
});

// DELETE /api/groups/:id/members/:userId - Kick member (owner, moderator, or platform admin)
router.delete('/:id/members/:userId', requireAuth, (req, res) => {
  const db = getDb();
  const groupId = Number(req.params.id);
  const targetUserId = Number(req.params.userId);

  const group = db.prepare('SELECT * FROM groups WHERE id = ?').get(groupId);
  if (!group) return res.status(404).json({ error: 'Group not found.' });

  if (targetUserId === group.owner_id) {
    return res.status(400).json({ error: 'Cannot remove the group owner.' });
  }

  const actorMembership = db
    .prepare('SELECT role FROM group_members WHERE group_id = ? AND user_id = ?')
    .get(groupId, req.user.id);

  const canManage =
    req.user.role === 'admin' ||
    group.owner_id === req.user.id ||
    actorMembership?.role === 'moderator';

  if (!canManage) {
    return res.status(403).json({ error: 'Only group owners, moderators, or admins can remove members.' });
  }

  db.prepare('DELETE FROM group_members WHERE group_id = ? AND user_id = ?').run(groupId, targetUserId);
  broadcastToChannel(`group:${groupId}`, { type: 'member:removed', groupId, userId: targetUserId });
  res.json({ removed: true });
});

// PATCH /api/groups/:id/members/:userId - Owner promotes/demotes moderator
router.patch('/:id/members/:userId', requireAuth, (req, res) => {
  const db = getDb();
  const groupId = Number(req.params.id);
  const targetUserId = Number(req.params.userId);
  const role = req.body?.role;
  if (role !== 'moderator' && role !== 'member') {
    return res.status(400).json({ error: 'Role must be moderator or member.' });
  }

  const group = db.prepare('SELECT * FROM groups WHERE id = ?').get(groupId);
  if (!group) return res.status(404).json({ error: 'Group not found.' });
  if (group.owner_id !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Only the group owner or admin can update member roles.' });
  }
  if (targetUserId === group.owner_id) {
    return res.status(400).json({ error: 'Cannot change the owner role.' });
  }

  db.prepare('UPDATE group_members SET role = ? WHERE group_id = ? AND user_id = ?').run(
    role,
    groupId,
    targetUserId
  );
  res.json({ updated: true, role });
});

export default router;
