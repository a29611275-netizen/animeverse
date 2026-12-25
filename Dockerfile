FROM node:24-slim

WORKDIR /app

# Install pnpm matching workspace version
RUN corepack enable && corepack prepare pnpm@latest --activate

# Copy lockfile & workspace config first for cached dependency install
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

# Copy application source & bundled character portraits
COPY . .

# Build React frontend into dist/
RUN pnpm build

ENV NODE_ENV=production
ENV PORT=3001
ENV STORAGE_DIR=/app/storage

VOLUME ["/app/storage"]
EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3001) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server/index.js"]
