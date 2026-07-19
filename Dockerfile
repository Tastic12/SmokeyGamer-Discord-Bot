FROM node:20-alpine AS base
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY packages/shared/package.json packages/shared/
COPY packages/db/package.json packages/db/
COPY apps/bot/package.json apps/bot/
COPY apps/api/package.json apps/api/
COPY apps/dashboard/package.json apps/dashboard/
RUN pnpm install --frozen-lockfile

FROM deps AS build
ARG NEXT_PUBLIC_API_URL=http://localhost:4000
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
COPY . .
RUN pnpm --filter @smokey/shared build \
 && pnpm --filter @smokey/db generate \
 && pnpm --filter @smokey/db build \
 && pnpm --filter @smokey/bot build \
 && pnpm --filter @smokey/api build \
 && pnpm --filter @smokey/dashboard build

# Shared runtime image used by Railway / any cloud host
FROM base AS runtime
ENV NODE_ENV=production
COPY --from=build /app /app
WORKDIR /app

FROM runtime AS migrate
WORKDIR /app/packages/db
CMD ["pnpm", "exec", "prisma", "migrate", "deploy"]

FROM runtime AS bot
WORKDIR /app/apps/bot
CMD ["node", "dist/index.js"]

FROM runtime AS api
WORKDIR /app/apps/api
EXPOSE 4000
CMD ["node", "dist/index.js"]

FROM runtime AS dashboard
WORKDIR /app/apps/dashboard
EXPOSE 3000
CMD ["pnpm", "exec", "next", "start", "-H", "0.0.0.0", "-p", "3000"]
