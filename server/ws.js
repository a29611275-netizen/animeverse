import { WebSocketServer } from 'ws';
import { getUserFromToken } from './auth.js';
import { getDb } from './db.js';

const channelSubscribers = new Map(); // channel -> Set<ws>

function addSubscription(ws, channel) {
  if (!channelSubscribers.has(channel)) {
    channelSubscribers.set(channel, new Set());
  }
  channelSubscribers.get(channel).add(ws);
  ws.channels.add(channel);
}

function removeSubscription(ws, channel) {
  const set = channelSubscribers.get(channel);
  if (set) {
    set.delete(ws);
    if (set.size === 0) channelSubscribers.delete(channel);
  }
  ws.channels.delete(channel);
}

export function broadcastToChannel(channel, payload) {
  const set = channelSubscribers.get(channel);
  if (!set || set.size === 0) return;
  const serialized = JSON.stringify({ channel, ...payload });
  for (const client of set) {
    if (client.readyState === 1) {
      client.send(serialized);
    }
  }
}

export function setupWebSocketServer(httpServer) {
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  wss.on('connection', (ws, req) => {
    ws.channels = new Set();
    ws.user = null;

    try {
      const url = new URL(req.url, 'http://localhost');
      const token = url.searchParams.get('token');
      if (token) {
        const user = getUserFromToken(token);
        if (user && user.status === 'active') {
          ws.user = user;
        }
      }
    } catch {
      // ignore invalid URL
    }

    ws.on('message', (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }

      if (msg.type === 'auth' && msg.token) {
        const user = getUserFromToken(msg.token);
        ws.user = user && user.status === 'active' ? user : null;
        ws.send(JSON.stringify({ type: 'auth:ack', authenticated: Boolean(ws.user) }));
        return;
      }

      if (msg.type === 'subscribe' && typeof msg.channel === 'string') {
        if (msg.channel.startsWith('group:')) {
          const groupId = Number(msg.channel.split(':')[1]);
          if (!groupId || !ws.user) return;
          const db = getDb();
          const group = db.prepare('SELECT id, is_public FROM groups WHERE id = ?').get(groupId);
          if (!group) return;
          const membership = db
            .prepare('SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?')
            .get(groupId, ws.user.id);
          if (!membership && !group.is_public && ws.user.role !== 'admin') return;
        }
        addSubscription(ws, msg.channel);
        return;
      }

      if (msg.type === 'unsubscribe' && typeof msg.channel === 'string') {
        removeSubscription(ws, msg.channel);
        return;
      }

      if (msg.type === 'typing' && typeof msg.channel === 'string' && ws.user) {
        broadcastToChannel(msg.channel, {
          type: 'typing',
          userId: ws.user.id,
          username: ws.user.username,
        });
      }
    });

    ws.on('close', () => {
      for (const ch of [...ws.channels]) {
        removeSubscription(ws, ch);
      }
    });
  });

  return wss;
}
