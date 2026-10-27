# Forge API + built web app. Node runs the TypeScript sources directly (native type stripping),
# so the runtime keeps pnpm's symlinked workspace layout as is: no `pnpm deploy`, no prune.
FROM node:22-slim AS build
RUN npm i -g pnpm@12.15.0
WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile && pnpm --filter @forge/web build

FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app /app
# Public via Funnel: run unprivileged. /app stays root-owned and read-only to the app.
USER node
EXPOSE 3000
# exec: the API replaces the shell and receives SIGTERM directly.
CMD ["sh", "-c", "node packages/db/src/migrate-cli.ts && exec node apps/api/src/index.ts"]
