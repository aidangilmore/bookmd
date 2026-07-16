FROM node:22-alpine AS deps
WORKDIR /app

# Install all dependencies (dev + prod)
COPY package.json package-lock.json ./
RUN npm ci

# ── Development target ────────────────────────────────────────────

FROM deps AS dev
ENV NEXT_PUBLIC_API_BASE_URL=http://localhost:4000
EXPOSE 3000
CMD ["npm", "run", "dev"]

# ── Production target ─────────────────────────────────────────────

FROM deps AS builder

ARG NEXT_PUBLIC_API_BASE_URL
ENV NEXT_PUBLIC_API_BASE_URL=$NEXT_PUBLIC_API_BASE_URL

COPY . .
RUN npm run build

# Prune dev dependencies for a lean runtime image
FROM node:22-alpine AS prod
WORKDIR /app

COPY --from=builder /app/package.json /app/package-lock.json ./
RUN npm ci --omit=dev

COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/next.config.ts ./

EXPOSE 3000
CMD ["npm", "start"]
