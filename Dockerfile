# Stage 1: Build Vite frontend and compile standalone Node.js server
FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm install --no-audit --no-fund

COPY . .
ARG VITE_PASSWORD=123456
ENV VITE_PASSWORD=$VITE_PASSWORD

RUN npm run build
RUN ./node_modules/.bin/esbuild server.ts --bundle --platform=node --format=esm --outfile=server-dist/server.mjs --packages=external

# Stage 2: Lean production Node.js container (~150MB image, ~50-80MB runtime RAM)
# Runs comfortably on 256MB-512MB RAM (no 1GB required) on Fly.io, ClawCloud, Zeabur, Sealos, and VPS
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000

RUN npm install --no-save --no-package-lock --no-audit --no-fund express@^4.22.1 dotenv@^16.6.1 && npm cache clean --force

COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/server-dist/server.mjs ./server.mjs
COPY --from=builder /app/public ./public

RUN mkdir -p /app/.data/uploads

EXPOSE 3000 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD sh -c 'wget -qO- "http://127.0.0.1:${PORT:-3000}/api/health" || exit 1'

CMD ["node", "server.mjs"]
