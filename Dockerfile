# syntax=docker/dockerfile:1
#
# API image: NestJS compiled to dist/, served by `node dist/main.js`.
# Build from the repository root:
#   docker build -t mcp-gateway-api .
#
# No secret is baked in: every value is injected at runtime (compose env_file).
# The runtime stage installs postgresql-client because the Backups page shells
# out to `pg_dump`; without it manual backups record a failed row.

FROM node:22-alpine AS base
# husky's `prepare` script has no .git in the build context and is irrelevant here.
ENV HUSKY=0
RUN npm install --global pnpm@10.33.0
WORKDIR /app

# Full install (dev deps included) — TypeScript is a devDependency and the
# build needs it. Lockfile must match, so all workspace manifests are copied.
FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json packages/shared/package.json
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
RUN pnpm install --frozen-lockfile
COPY packages/shared packages/shared
COPY apps/api apps/api
# @app/shared has no build step: its `exports` points at TS source and only the
# Vite bundle consumes it, so pnpm skips it here and emits the API. Migrations
# stay in apps/api/migrations and are copied into the runtime image below.
RUN pnpm --filter @app/shared --filter @app/api build

# Production dependencies only. `--filter @app/api...` selects the API and its
# workspace dependency (@app/shared); `--ignore-scripts` skips install hooks
# that are unnecessary for these pure-JS runtime packages (and the root husky
# prepare, which has no git directory to install into).
FROM base AS prod-deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json packages/shared/package.json
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
RUN pnpm install --frozen-lockfile --prod --filter @app/api... --ignore-scripts

FROM node:22-alpine AS runtime
RUN apk add --no-cache postgresql-client
# The named volume is first populated from this directory, so its ownership
# must be the runtime user's — otherwise `pg_dump` cannot write the backup file
# and every manual backup records a failed row.
RUN mkdir -p /data/backups && chown node:node /data/backups
ENV NODE_ENV=production
ENV HUSKY=0
WORKDIR /app

# node_modules from the prod-deps stage keeps pnpm's relative symlink layout:
# /app/apps/api/node_modules -> ../../../node_modules/.pnpm/...
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=prod-deps /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=prod-deps /app/packages/shared/package.json ./packages/shared/package.json

COPY --from=build /app/apps/api/package.json ./apps/api/package.json
COPY --from=build /app/apps/api/dist ./apps/api/dist
COPY --from=build /app/apps/api/migrations ./apps/api/migrations

WORKDIR /app/apps/api
USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]
