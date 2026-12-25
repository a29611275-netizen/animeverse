# AnimeVerse — Anime Character Encyclopedia, Creator & Community Platform

AnimeVerse is a full-stack anime character database, biography wiki, custom original character (OC) studio, character community hub, and real-time group chat platform.

## Tech Stack

- **Frontend**: React 19, React Router, Vite, Tailwind CSS v4, Lucide Icons
- **Backend**: Node.js, Express 5, `ws` (WebSockets for real-time group chats and live community feeds)
- **Database & Storage**: Built-in `node:sqlite` (`DatabaseSync` with WAL mode & foreign keys) + persistent upload storage
- **Auth & Security**: `scrypt` password hashing, HMAC-SHA256 JWT tokens, server-verified Role-Based Access Control (RBAC)

## Demo Credentials

- **Admin Account**: `admin@animeverse.app` / `Admin@AnimeVerse2026`
- **Demo User Account**: `otaku@animeverse.app` / `Otaku@2026`
- **Second User Account**: `hinata@animeverse.app` / `Shinobi@2026`

## Local Development

```bash
pnpm install
pnpm seed        # Optional: pre-seeds DB (auto-runs on first server start if empty)
pnpm dev         # API (:3001) + Vite client (:5173)
pnpm test        # Run API & WebSocket integration tests
pnpm build && pnpm start
```

---

## 24/7 Cloud Hosting (Permanent Public URL)

AnimeVerse includes ready-to-use deployment configs with persistent storage (`STORAGE_DIR=/app/storage`) so your SQLite database, JWT secret, and uploaded images survive restarts and redeploys.

### Option 1: Render (`render.yaml`)
1. Push this project to a GitHub repository.
2. In Render, click **New → Blueprint** and select your repo (`render.yaml` is detected automatically).
3. Set `ADMIN_PASSWORD` when prompted (`JWT_SECRET` is auto-generated).
4. Deploy — Render mounts a 1 GB persistent disk at `/app/storage` and gives you a permanent `https://animeverse.onrender.com` URL with WebSockets enabled.

### Option 2: Fly.io (`fly.toml`)
```bash
fly launch --copy-config --no-deploy
fly volumes create animeverse_storage --size 1 --region sin
fly secrets set JWT_SECRET="$(openssl rand -hex 32)" ADMIN_PASSWORD="YourStrongPassword"
fly deploy
```
`fly.toml` keeps `min_machines_running = 1` and `auto_stop_machines = "off"` for true 24/7 uptime.

### Option 3: Railway (`railway.json`)
1. Connect your GitHub repo to Railway (`railway.json` uses `Dockerfile`).
2. Add a **Volume** mounted at `/app/storage`.
3. Set environment variables: `STORAGE_DIR=/app/storage`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`.
4. Generate a public domain in Railway Settings.

### Option 4: Docker on Any VPS (Ubuntu / Debian)
```bash
docker build -t animeverse .
docker run -d \
  --name animeverse \
  --restart unless-stopped \
  -p 3001:3001 \
  -v animeverse_storage:/app/storage \
  -e JWT_SECRET="replace-with-long-random-secret" \
  -e ADMIN_EMAIL="admin@animeverse.app" \
  -e ADMIN_PASSWORD="YourStrongPassword" \
  animeverse
```
Put Nginx or Caddy in front with HTTPS + WebSocket proxying (`Upgrade` / `Connection` headers) for a custom domain.
