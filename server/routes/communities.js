import express from 'express';
import { getDb } from '../db.js';
import { authenticateOptional, requireAuth } from '../auth.js';
import { broadcastToChannel } from '../ws.js';

const router = express.Router();

function getBlockedUserIds(db, userId) {
  if (!userId) return new Set();
  const rows = db.prepare('SELECT blocked_id FROM user_blocks WHERE blocker_id = ?').all(userId);
  return new Set(rows.map((r) => r.blocked_id));
}

// GET /api/communities - Directory + trending + recent discussions
router.get('/', authenticateOptional, (req, res) => {
  const db = getDb();
  const q = String(req.query.q || '').trim();
  const where = q ? `WHERE (cm.name LIKE ? OR c.anime_title LIKE ?)` : '';
  const params = q ? [`%${q}%`, `%${q}%`] : [];

  const communities = db
    .prepare(
      `SELECT cm.*, c.name as character_name, c.slug as character_slug, c.anime_title, c.image_url, c.is_official,
         (SELECT COUNT(*) FROM community_members m WHERE m.community_id = cm.id) as member_count,
         (SELECT COUNT(*) FROM posts p WHERE p.community_id = cm.id) as post_count,
         (SELECT MAX(p.created_at) FROM posts p WHERE p.community_id = cm.id) as last_activity_at
       FROM communities cm
       JOIN characters c ON cm.character_id = c.id AND c.status = 'approved'
       ${where}
       ORDER BY post_count DESC, member_count DESC, c.popularity DESC`
    )
    .all(...params)
    .map((row) => ({
      ...row,
      is_official: Boolean(row.is_official),
    }));

  const recentDiscussions = db
    .prepare(
      `SELECT p.*, u.username as author_username, u.avatar_url as author_avatar,
         cm.slug as community_slug, cm.name as community_name, c.name as character_name, c.image_url as character_image,
         (SELECT COUNT(*) FROM comments co WHERE co.post_id = p.id) as comments_count
       FROM posts p
       JOIN users u ON p.author_id = u.id
       JOIN communities cm ON p.community_id = cm.id
       JOIN characters c ON cm.character_id = c.id
       ORDER BY p.created_at DESC
       LIMIT 8`
    )
    .all();

  res.json({ communities, recentDiscussions });
});

// GET /api/communities/:slugOrId - Community details, members & discussion feed
router.get('/:slugOrId', authenticateOptional, (req, res) => {
  const db = getDb();
  const key = req.params.slugOrId;
  const isNum = /^\d+$/.test(key);

  const community = db
    .prepare(
      `SELECT cm.*, c.name as character_name, c.slug as character_slug, c.anime_title,
         c.image_url as character_image, c.short_description, c.is_official,
         (SELECT COUNT(*) FROM community_members m WHERE m.community_id = cm.id) as member_count,
         (SELECT COUNT(*) FROM posts p WHERE p.community_id = cm.id) as post_count
       FROM communities cm
       JOIN characters c ON cm.character_id = c.id AND c.status = 'approved'
       WHERE ${isNum ? 'cm.id = ?' : 'cm.slug = ?'}`
    )
    .get(isNum ? Number(key) : key);

  if (!community) {
    return res.status(404).json({ error: 'Community not found.' });
  }

  const isMember = req.user
    ? Boolean(
        db
          .prepare('SELECT 1 FROM community_members WHERE community_id = ? AND user_id = ?')
          .get(community.id, req.user.id)
      )
    : false;

  const members = db
    .prepare(
      `SELECT u.id, u.username, u.avatar_url, u.role, cm.joined_at
       FROM community_members cm
       JOIN users u ON cm.user_id = u.id
       WHERE cm.community_id = ? AND u.status = 'active'
       ORDER BY cm.joined_at DESC
       LIMIT 24`
    )
    .all(community.id);

  const blocked = getBlockedUserIds(db, req.user?.id);

  const rawPosts = db
    .prepare(
      `SELECT p.*, u.username as author_username, u.avatar_url as author_avatar, u.role as author_role
       FROM posts p
       JOIN users u ON p.author_id = u.id
       WHERE p.community_id = ? AND u.status != 'banned'
       ORDER BY p.created_at DESC, p.id DESC`
    )
    .all(community.id)
    .filter((p) => !blocked.has(p.author_id));

  const userVotes = new Map();
  if (req.user && rawPosts.length > 0) {
    const votes = db
      .prepare('SELECT post_id, vote FROM post_votes WHERE user_id = ?')
      .all(req.user.id);
    for (const v of votes) userVotes.set(v.post_id, v.vote);
  }

  const posts = rawPosts.map((post) => {
    const comments = db
      .prepare(
        `SELECT co.*, u.username as author_username, u.avatar_url as author_avatar, u.role as author_role
         FROM comments co
         JOIN users u ON co.author_id = u.id
         WHERE co.post_id = ? AND u.status != 'banned'
         ORDER BY co.created_at ASC, co.id ASC`
      )
      .all(post.id)
      .filter((c) => !blocked.has(c.author_id));

    return {
      ...post,
      user_vote: userVotes.get(post.id) || 0,
      comments,
    };
  });

  res.json({
    community: {
      ...community,
      is_official: Boolean(community.is_official),
      is_member: isMember,
    },
    members,
    posts,
  });
});

// POST /api/communities/:id/join - Join or leave
router.post('/:id/join', requireAuth, (req, res) => {
  const db = getDb();
  const communityId = Number(req.params.id);
  const comm = db.prepare('SELECT id FROM communities WHERE id = ?').get(communityId);
  if (!comm) return res.status(404).json({ error: 'Community not found.' });

  const existing = db
    .prepare('SELECT 1 FROM community_members WHERE community_id = ? AND user_id = ?')
    .get(communityId, req.user.id);

  if (existing) {
    db.prepare('DELETE FROM community_members WHERE community_id = ? AND user_id = ?').run(
      communityId,
      req.user.id
    );
  } else {
    db.prepare('INSERT INTO community_members (community_id, user_id) VALUES (?, ?)').run(
      communityId,
      req.user.id
    );
  }

  const memberCount = db
    .prepare('SELECT COUNT(*) as c FROM community_members WHERE community_id = ?')
    .get(communityId).c;

  res.json({ joined: !existing, member_count: memberCount });
});

// POST /api/communities/:id/posts - Create discussion post
router.post('/:id/posts', requireAuth, (req, res) => {
  const db = getDb();
  const communityId = Number(req.params.id);
  const comm = db.prepare('SELECT id FROM communities WHERE id = ?').get(communityId);
  if (!comm) return res.status(404).json({ error: 'Community not found.' });

  const { title, content, tag = 'Discussion', image_url = '' } = req.body || {};
  const cleanTitle = String(title || '').trim();
  const cleanContent = String(content || '').trim();

  if (cleanTitle.length < 3 || cleanTitle.length > 150) {
    return res.status(400).json({ error: 'Post title must be 3–150 characters.' });
  }
  if (cleanContent.length < 3 || cleanContent.length > 4000) {
    return res.status(400).json({ error: 'Post content must be 3–4000 characters.' });
  }

  // Auto-join community when posting
  db.prepare('INSERT OR IGNORE INTO community_members (community_id, user_id) VALUES (?, ?)').run(
    communityId,
    req.user.id
  );

  const result = db
    .prepare(
      `INSERT INTO posts (community_id, author_id, title, content, tag, image_url)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(communityId, req.user.id, cleanTitle, cleanContent, String(tag).slice(0, 40), String(image_url || '').slice(0, 500));

  const post = db
    .prepare(
      `SELECT p.*, u.username as author_username, u.avatar_url as author_avatar, u.role as author_role
       FROM posts p JOIN users u ON p.author_id = u.id WHERE p.id = ?`
    )
    .get(result.lastInsertRowid);

  const enriched = { ...post, user_vote: 0, comments: [] };
  broadcastToChannel(`community:${communityId}`, { type: 'post:created', post: enriched });

  res.status(201).json({ post: enriched });
});

// POST /api/communities/posts/:postId/vote - Like or dislike
router.post('/posts/:postId/vote', requireAuth, (req, res) => {
  const db = getDb();
  const postId = Number(req.params.postId);
  const vote = Number(req.body?.vote);
  if (vote !== 1 && vote !== -1) {
    return res.status(400).json({ error: 'Vote must be 1 (like) or -1 (dislike).' });
  }

  const post = db.prepare('SELECT id, community_id FROM posts WHERE id = ?').get(postId);
  if (!post) return res.status(404).json({ error: 'Post not found.' });

  const existing = db
    .prepare('SELECT vote FROM post_votes WHERE post_id = ? AND user_id = ?')
    .get(postId, req.user.id);

  let nextUserVote = vote;
  if (existing && existing.vote === vote) {
    db.prepare('DELETE FROM post_votes WHERE post_id = ? AND user_id = ?').run(postId, req.user.id);
    nextUserVote = 0;
  } else if (existing) {
    db.prepare('UPDATE post_votes SET vote = ? WHERE post_id = ? AND user_id = ?').run(
      vote,
      postId,
      req.user.id
    );
  } else {
    db.prepare('INSERT INTO post_votes (post_id, user_id, vote) VALUES (?, ?, ?)').run(
      postId,
      req.user.id,
      vote
    );
  }

  const counts = db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN vote = 1 THEN 1 ELSE 0 END), 0) as likes,
         COALESCE(SUM(CASE WHEN vote = -1 THEN 1 ELSE 0 END), 0) as dislikes
       FROM post_votes WHERE post_id = ?`
    )
    .get(postId);

  db.prepare('UPDATE posts SET likes_count = ?, dislikes_count = ? WHERE id = ?').run(
    counts.likes,
    counts.dislikes,
    postId
  );

  broadcastToChannel(`community:${post.community_id}`, {
    type: 'post:voted',
    postId,
    likes_count: counts.likes,
    dislikes_count: counts.dislikes,
  });

  res.json({
    postId,
    user_vote: nextUserVote,
    likes_count: counts.likes,
    dislikes_count: counts.dislikes,
  });
});

// POST /api/communities/posts/:postId/comments - Comment or reply
router.post('/posts/:postId/comments', requireAuth, (req, res) => {
  const db = getDb();
  const postId = Number(req.params.postId);
  const { content, parent_id = null } = req.body || {};
  const clean = String(content || '').trim();

  if (clean.length < 1 || clean.length > 2000) {
    return res.status(400).json({ error: 'Comment must be 1–2000 characters.' });
  }

  const post = db.prepare('SELECT id, community_id FROM posts WHERE id = ?').get(postId);
  if (!post) return res.status(404).json({ error: 'Post not found.' });

  if (parent_id) {
    const parent = db
      .prepare('SELECT id FROM comments WHERE id = ? AND post_id = ?')
      .get(Number(parent_id), postId);
    if (!parent) return res.status(400).json({ error: 'Parent comment not found.' });
  }

  const resInsert = db
    .prepare(
      `INSERT INTO comments (post_id, author_id, parent_id, content)
       VALUES (?, ?, ?, ?)`
    )
    .run(postId, req.user.id, parent_id ? Number(parent_id) : null, clean);

  const comment = db
    .prepare(
      `SELECT co.*, u.username as author_username, u.avatar_url as author_avatar, u.role as author_role
       FROM comments co JOIN users u ON co.author_id = u.id WHERE co.id = ?`
    )
    .get(resInsert.lastInsertRowid);

  broadcastToChannel(`community:${post.community_id}`, {
    type: 'comment:created',
    postId,
    comment,
  });

  res.status(201).json({ comment });
});

// DELETE /api/communities/posts/:postId
router.delete('/posts/:postId', requireAuth, (req, res) => {
  const db = getDb();
  const postId = Number(req.params.postId);
  const post = db.prepare('SELECT id, author_id, community_id FROM posts WHERE id = ?').get(postId);
  if (!post) return res.status(404).json({ error: 'Post not found.' });
  if (post.author_id !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Not allowed to delete this post.' });
  }
  db.prepare('DELETE FROM posts WHERE id = ?').run(postId);
  broadcastToChannel(`community:${post.community_id}`, { type: 'post:deleted', postId });
  res.json({ deleted: true });
});

// DELETE /api/communities/comments/:commentId
router.delete('/comments/:commentId', requireAuth, (req, res) => {
  const db = getDb();
  const commentId = Number(req.params.commentId);
  const comment = db
    .prepare(
      `SELECT co.id, co.author_id, co.post_id, p.community_id
       FROM comments co JOIN posts p ON co.post_id = p.id WHERE co.id = ?`
    )
    .get(commentId);
  if (!comment) return res.status(404).json({ error: 'Comment not found.' });
  if (comment.author_id !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Not allowed to delete this comment.' });
  }
  db.prepare('DELETE FROM comments WHERE id = ?').run(commentId);
  broadcastToChannel(`community:${comment.community_id}`, {
    type: 'comment:deleted',
    postId: comment.post_id,
    commentId,
  });
  res.json({ deleted: true });
});

export default router;
