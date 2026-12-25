import http from 'node:http';
import os from 'node:os';
import { config } from './config.js';
import { getDb } from './db.js';
import { seedDatabase } from './seed.js';
import { createApp } from './app.js';
import { setupWebSocketServer } from './ws.js';

function getLanUrls(port) {
  const urls = [];
  const nets = os.networkInterfaces();
  for (const ifaces of Object.values(nets)) {
    for (const net of ifaces || []) {
      if (net.family === 'IPv4' && !net.internal) {
        urls.push(`http://${net.address}:${port}`);
      }
    }
  }
  return urls;
}

async function start() {
  const db = getDb();
  const count = db.prepare('SELECT COUNT(*) as c FROM characters').get().c;
  if (count === 0) {
    console.log('Database empty — seeding AnimeVerse characters & communities...');
    const res = await seedDatabase();
    console.log('Seeded:', res);
  }

  const app = createApp();
  const server = http.createServer(app);
  setupWebSocketServer(server);

  server.listen(config.port, '0.0.0.0', () => {
    console.log(`AnimeVerse server running at http://localhost:${config.port}`);
    for (const lan of getLanUrls(config.port)) {
      console.log(`LAN URL: ${lan}`);
    }
  });
}

start().catch((err) => {
  console.error('Failed to start AnimeVerse server:', err);
  process.exit(1);
});
