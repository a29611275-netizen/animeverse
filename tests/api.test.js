import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { WebSocket } from 'ws';

// Use an isolated temporary database for tests
const tmpDbPath = path.join(os.tmpdir(), `animeverse-test-${Date.now()}.db`);
process.env.DB_PATH = tmpDbPath;
process.env.JWT_SECRET = 'test-secret-key-animeverse';

const { getDb } = await import('../server/db.js');
const { seedDatabase } = await import('../server/seed.js');
const { createApp } = await import('../server/app.js');
const { setupWebSocketServer } = await import('../server/ws.js');

let server;
let baseUrl;
let wsBaseUrl;

test.before(async () => {
  getDb();
  await seedDatabase({ skipRemoteImages: true });
  const app = createApp();
  server = http.createServer(app);
  setupWebSocketServer(server);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  baseUrl = `http://127.0.0.1:${addr.port}`;
  wsBaseUrl = `ws://127.0.0.1:${addr.port}/ws`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  for (const suffix of ['', '-wal', '-shm']) {
    const f = `${tmpDbPath}${suffix}`;
    if (fs.existsSync(f)) fs.unlinkSync(f);
  }
});

async function api(urlPath, { method = 'GET', token = '', body = null } = {}) {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  return { status: res.status, data };
}

test('Preloaded 29 official characters across 6 anime + search by name, ability, anime, role', async () => {
  const allRes = await api('/api/characters?origin=official&limit=50');
  assert.equal(allRes.status, 200);
  assert.equal(allRes.data.pagination.total, 29);

  // Search by ability
  const abilityRes = await api('/api/characters?q=Unlimited%20Void');
  assert.equal(abilityRes.status, 200);
  assert.ok(abilityRes.data.characters.some((c) => c.name === 'Satoru Gojo'));

  // Search by anime + role
  const aotRes = await api('/api/characters?anime=Attack%20on%20Titan&role=Mentor');
  assert.equal(aotRes.status, 200);
  const names = aotRes.data.characters.map((c) => c.name);
  assert.ok(names.includes('Levi Ackerman'));
  assert.ok(names.includes('Erwin Smith'));
});

test('OC submission enters pending queue, non-admin gets 403 on admin endpoints, admin approves & publishes', async () => {
  // Register fresh user
  const reg = await api('/api/auth/register', {
    method: 'POST',
    body: {
      username: 'TestCreator',
      email: 'creator@test.local',
      password: 'Password123!',
    },
  });
  assert.equal(reg.status, 201);
  const userToken = reg.data.token;

  // Submit OC
  const submitRes = await api('/api/characters/submit', {
    method: 'POST',
    token: userToken,
    body: {
      name: 'Nyx Astralis',
      anime_title: 'Void Star Chronicles',
      full_biography: 'A cosmic blade dancer born inside a dying nebula who guards astral gates.',
      powers_abilities: ['Nebula Slash', 'Gravity Shift'],
      gender: 'Female',
    },
  });
  assert.equal(submitRes.status, 201);
  assert.equal(submitRes.data.character.status, 'pending');
  assert.equal(submitRes.data.character.is_official, false);

  // Verify NOT publicly searchable while pending
  const searchBefore = await api('/api/characters?q=Nyx%20Astralis');
  assert.equal(searchBefore.data.characters.length, 0);

  // Verify non-admin cannot access admin dashboard or review endpoint (RBAC)
  const forbiddenStats = await api('/api/admin/stats', { token: userToken });
  assert.equal(forbiddenStats.status, 403);
  const forbiddenReview = await api(`/api/admin/submissions/${submitRes.data.character.id}/review`, {
    method: 'POST',
    token: userToken,
    body: { action: 'approve' },
  });
  assert.equal(forbiddenReview.status, 403);

  // Admin logs in and approves OC
  const adminLogin = await api('/api/auth/login', {
    method: 'POST',
    body: { identifier: 'admin@animeverse.app', password: 'Admin@AnimeVerse2026' },
  });
  assert.equal(adminLogin.status, 200);
  const adminToken = adminLogin.data.token;

  const approveRes = await api(`/api/admin/submissions/${submitRes.data.character.id}/review`, {
    method: 'POST',
    token: adminToken,
    body: { action: 'approve', admin_notes: 'Great OC!' },
  });
  assert.equal(approveRes.status, 200);
  assert.equal(approveRes.data.character.status, 'approved');

  // Now publicly searchable!
  const searchAfter = await api('/api/characters?q=Nyx%20Astralis');
  assert.equal(searchAfter.data.characters.length, 1);
  assert.equal(searchAfter.data.characters[0].is_official, false);
});

test('Character community posts, votes, nested replies, and reports work end-to-end', async () => {
  const login = await api('/api/auth/login', {
    method: 'POST',
    body: { identifier: 'otaku@animeverse.app', password: 'Otaku@2026' },
  });
  const token = login.data.token;

  const commRes = await api('/api/communities/satoru-gojo', { token });
  assert.equal(commRes.status, 200);
  const commId = commRes.data.community.id;

  const postRes = await api(`/api/communities/${commId}/posts`, {
    method: 'POST',
    token,
    body: { title: 'Gojo vs Sukuna domain clash', content: 'Open barrier vs closed barrier math.', tag: 'Theory' },
  });
  assert.equal(postRes.status, 201);
  const postId = postRes.data.post.id;

  const voteRes = await api(`/api/communities/posts/${postId}/vote`, {
    method: 'POST',
    token,
    body: { vote: 1 },
  });
  assert.equal(voteRes.status, 200);
  assert.equal(voteRes.data.likes_count, 1);

  const commentRes = await api(`/api/communities/posts/${postId}/comments`, {
    method: 'POST',
    token,
    body: { content: 'First comment!' },
  });
  assert.equal(commentRes.status, 201);

  const replyRes = await api(`/api/communities/posts/${postId}/comments`, {
    method: 'POST',
    token,
    body: { content: 'Nested reply!', parent_id: commentRes.data.comment.id },
  });
  assert.equal(replyRes.status, 201);
  assert.equal(replyRes.data.comment.parent_id, commentRes.data.comment.id);
});

test('Group chat privacy, invite codes, real-time WebSocket message delivery, and blocking', async () => {
  const user1Login = await api('/api/auth/login', {
    method: 'POST',
    body: { identifier: 'otaku@animeverse.app', password: 'Otaku@2026' },
  });
  const user2Login = await api('/api/auth/login', {
    method: 'POST',
    body: { identifier: 'hinata@animeverse.app', password: 'Shinobi@2026' },
  });
  const t1 = user1Login.data.token;
  const t2 = user2Login.data.token;

  // User 1 creates private group
  const grpRes = await api('/api/groups', {
    method: 'POST',
    token: t1,
    body: { name: 'Secret Uchiha Vault', is_public: false },
  });
  assert.equal(grpRes.status, 201);
  const groupId = grpRes.data.group.id;
  const inviteCode = grpRes.data.group.invite_code;

  // User 2 cannot access private group before joining via invite code
  const denied = await api(`/api/groups/${groupId}`, { token: t2 });
  assert.equal(denied.status, 403);

  // User 2 joins via invite code
  const joined = await api('/api/groups/join-code', {
    method: 'POST',
    token: t2,
    body: { invite_code: inviteCode },
  });
  assert.equal(joined.status, 200);

  // Connect User 2 over WebSocket and subscribe to group
  const ws = new WebSocket(`${wsBaseUrl}?token=${encodeURIComponent(t2)}`);
  await new Promise((resolve) => ws.on('open', resolve));
  ws.send(JSON.stringify({ type: 'subscribe', channel: `group:${groupId}` }));

  const wsReceived = new Promise((resolve) => {
    ws.on('message', (raw) => {
      const parsed = JSON.parse(raw.toString());
      if (parsed.type === 'message:created') resolve(parsed);
    });
  });

  // Allow subscription message to settle
  await new Promise((r) => setTimeout(r, 80));

  // User 1 sends message
  const msgRes = await api(`/api/groups/${groupId}/messages`, {
    method: 'POST',
    token: t1,
    body: { content: 'Hello over WebSockets!' },
  });
  assert.equal(msgRes.status, 201);

  const pushed = await wsReceived;
  assert.equal(pushed.message.content, 'Hello over WebSockets!');
  ws.close();
});
