# ============================================================
# API Gateway Dockerfile - Multi-stage Build
# ============================================================

# Base image
FROM node:20-alpine AS base

# Install dependencies for native modules
RUN apk add --no-cache \
    python3 \
    make \
    g++ \
    libc6-compat \
    openssl \
    curl

WORKDIR /app

# Install pnpm
RUN npm install -g pnpm@10

# ============================================================
# Development Stage
# ============================================================
FROM base AS development

# Copy package files
COPY package.json pnpm-lock.yaml turbo.json ./
COPY apps/api/package.json ./apps/api/
COPY packages/*/package.json ./packages/

# Install all dependencies
RUN pnpm install --frozen-lockfile

# Copy source code
COPY . .

# Expose port
EXPOSE 7001

# Start development server
CMD ["pnpm", "dev", "--filter=api"]

# ============================================================
# Builder Stage
# ============================================================
FROM base AS builder

# Copy package files
COPY package.json pnpm-lock.yaml turbo.json ./
COPY apps/api/package.json ./apps/api/
COPY packages/*/package.json ./packages/

# Install all dependencies
RUN pnpm install --frozen-lockfile --prod=false

# Copy source code
COPY . .

# Build API
RUN pnpm build --filter=api

# Prune dev dependencies
RUN pnpm prune --prod

# ============================================================
# Production Stage
# ============================================================
FROM node:20-alpine AS production

# Install runtime dependencies
RUN apk add --no-cache \
    dumb-init \
    curl \
    openssl

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nextjs -u 1001

WORKDIR /app

# Copy built application
COPY --from=builder --chown=nextjs:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=nextjs:nodejs /app/apps/api/dist ./dist
COPY --from=builder --chown=nextjs:nodejs /app/apps/api/package.json ./package.json
COPY --from=builder --chown=nextjs:nodejs /app/packages ./packages

# Switch to non-root user
USER nextjs

# Expose port
EXPOSE 7001

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
    CMD wget --no-verbose --tries=1 --spider http://localhost:7001/health || exit 1

# Start production server
ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "dist/index.js"]