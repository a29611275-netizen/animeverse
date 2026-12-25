import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, '..');

function loadEnvFile() {
  const envPath = path.join(ROOT_DIR, '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

loadEnvFile();

const storageRoot = process.env.STORAGE_DIR
  ? path.resolve(ROOT_DIR, process.env.STORAGE_DIR)
  : null;

const dataDir = storageRoot || path.join(ROOT_DIR, 'data');
fs.mkdirSync(dataDir, { recursive: true });

// Persist a local JWT secret if none is set in env so sessions survive server restarts
const secretFile = path.join(dataDir, '.jwt_secret');
function getJwtSecret() {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  if (fs.existsSync(secretFile)) {
    return fs.readFileSync(secretFile, 'utf8').trim();
  }
  const generated = crypto.randomBytes(48).toString('hex');
  fs.writeFileSync(secretFile, generated, { mode: 0o600 });
  return generated;
}

export const config = {
  port: Number(process.env.PORT || 3001),
  jwtSecret: getJwtSecret(),
  dbPath: process.env.DB_PATH
    ? path.resolve(ROOT_DIR, process.env.DB_PATH)
    : path.join(dataDir, 'animeverse.db'),
  uploadDir: process.env.UPLOAD_DIR
    ? path.resolve(ROOT_DIR, process.env.UPLOAD_DIR)
    : storageRoot
      ? path.join(storageRoot, 'uploads')
      : path.join(__dirname, 'uploads'),
  adminEmail: process.env.ADMIN_EMAIL || 'admin@animeverse.app',
  adminPassword: process.env.ADMIN_PASSWORD || 'Admin@AnimeVerse2026',
  isProd: process.env.NODE_ENV === 'production',
};

fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });
fs.mkdirSync(config.uploadDir, { recursive: true });
fs.mkdirSync(path.join(config.uploadDir, 'characters'), { recursive: true });
fs.mkdirSync(path.join(config.uploadDir, 'user-media'), { recursive: true });

// Sync bundled character portraits into custom uploadDir on first boot
const bundledCharsDir = path.join(__dirname, 'uploads', 'characters');
const activeCharsDir = path.join(config.uploadDir, 'characters');
if (bundledCharsDir !== activeCharsDir && fs.existsSync(bundledCharsDir)) {
  for (const file of fs.readdirSync(bundledCharsDir)) {
    const dest = path.join(activeCharsDir, file);
    if (!fs.existsSync(dest)) {
      fs.copyFileSync(path.join(bundledCharsDir, file), dest);
    }
  }
}
