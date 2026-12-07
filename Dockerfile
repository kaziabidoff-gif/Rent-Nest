
FROM node:24-bookworm-slim AS base

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"

RUN corepack enable

WORKDIR /app

FROM base AS dependencies

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json ./apps/api/package.json

RUN pnpm install --frozen-lockfile

FROM dependencies AS builder

COPY . .

RUN DIRECT_URL="postgresql://build:build@localhost:5432/build" \
    pnpm --filter @rent-nest/api exec prisma generate

RUN pnpm --filter @rent-nest/api build

RUN PRISMA_GENERATED_DIR="$(find /app/node_modules/.pnpm -type d -path '*/node_modules/.prisma/client' -print -quit)" \
    && test -n "$PRISMA_GENERATED_DIR" \
    && mkdir -p /tmp/prisma-generated \
    && cp -a "$PRISMA_GENERATED_DIR" /tmp/prisma-generated/client

FROM base AS runner

ENV NODE_ENV=production
ENV PORT=4000

WORKDIR /app

COPY --from=dependencies /app/package.json ./package.json
COPY --from=dependencies /app/pnpm-workspace.yaml ./pnpm-workspace.yaml
COPY --from=dependencies /app/pnpm-lock.yaml ./pnpm-lock.yaml
COPY --from=dependencies /app/apps/api/package.json ./apps/api/package.json

RUN pnpm install --filter @rent-nest/api --prod --frozen-lockfile

COPY --from=builder /app/apps/api/dist ./apps/api/dist
COPY --from=builder /tmp/prisma-generated/client /tmp/prisma-generated-client

RUN CLIENT_PACKAGE="$(readlink -f /app/apps/api/node_modules/@prisma/client)" \
    && TARGET_DIR="$(dirname "$(dirname "$CLIENT_PACKAGE")")/.prisma/client" \
    && mkdir -p "$TARGET_DIR" \
    && cp -a /tmp/prisma-generated-client/. "$TARGET_DIR"/ \
    && rm -rf /tmp/prisma-generated-client

EXPOSE 4000

CMD ["node", "apps/api/dist/server.js"]
