# Pin to the local Bun version (package.json packageManager); bump together with @types/bun
ARG BUN_VERSION=1.4.4

FROM oven/bun:${BUN_VERSION}-slim AS base

WORKDIR /app

ENV NEXT_TELEMETRY_DISABLED=1

# ───────────── dependencies ─────────────
FROM base AS dependencies

# bunfig.toml: isolated linker, minimumReleaseAge (same install as local)
COPY package.json bun.lock bunfig.toml ./

RUN --mount=type=cache,target=/root/.bun/install/cache \
    bun install --frozen-lockfile

# ───────────── builder ─────────────
FROM dependencies AS builder

# NEXT_PUBLIC_* values are inlined at build time: declare them here as ARG + ENV when the first one is added
COPY . .

RUN bun run build

# ───────────── runner ─────────────
# output: 'standalone' traces the runtime files into .next/standalone, so node_modules is not copied
FROM base AS runner

ENV NODE_ENV=production
ENV PORT=3000
# Listen on every interface: the container's published port and the HEALTHCHECK (127.0.0.1) both reach it
ENV HOSTNAME=0.0.0.0

# Root-owned and read-only for the app user: the process cannot rewrite its own code.
# Static assets are not part of the standalone trace and must be copied next to it
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public

# The only paths Next.js writes at runtime: the ISR / image cache, and the route cache it keeps under the server output
# (ROUTE_CACHE_DIRECTORY in next/dist/server/lib/route-cache-key.js, Next.js 16.4). The rest of .next/server stays
# root-owned
RUN mkdir -p .next/cache .next/server/route-cache && chown bun:bun .next/cache .next/server/route-cache

USER bun

EXPOSE 3000

# Liveness for Docker and Coolify (`running:healthy`, which scripts/deploy.ts waits for). The slim image has no curl, so
# Bun fetches GET /health itself; the route is static and never calls the back-end
HEALTHCHECK --interval=10s --timeout=5s --start-period=15s --retries=3 \
    CMD ["bun", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]

CMD ["bun", "server.js"]
