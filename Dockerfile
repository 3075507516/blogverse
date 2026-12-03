# Stage 1: Build Vite frontend with npm
FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm install --no-audit --no-fund

COPY . .
ARG VITE_PASSWORD=123456
ENV VITE_PASSWORD=$VITE_PASSWORD

RUN npm run build

# Stage 2: Full-stack production Node.js container (port 3000)
# Compatible with ClawCloud (Cloady), Zeabur, Sealos, Coolify, 1Panel, Portainer, and VPS Docker
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000

COPY package.json package-lock.json* ./
RUN npm install --omit=dev --no-audit --no-fund && npm cache clean --force

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/server.ts ./server.ts
COPY --from=builder /app/server-lib.ts ./server-lib.ts
COPY --from=builder /app/public ./public
COPY --from=builder /app/tsconfig.json ./tsconfig.json

RUN mkdir -p /app/.data/uploads

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1

CMD ["./node_modules/.bin/tsx", "server.ts"]
