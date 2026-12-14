FROM node:22-alpine@sha256:2dcba0c1231f6aeb65339ab6c76a46f4c1e5f697de5a48243abdcbf50edbc498 AS builder
WORKDIR /repo
ENV NEXT_TELEMETRY_DISABLED=1
COPY apps/governance-console/package.json apps/governance-console/package-lock.json ./apps/governance-console/
COPY apps/governance-live/package.json apps/governance-live/package-lock.json ./apps/governance-live/
RUN npm ci --ignore-scripts --prefix apps/governance-console && npm ci --ignore-scripts --prefix apps/governance-live
COPY packages/console-shell/src/journeys.ts ./packages/console-shell/src/journeys.ts
COPY apps/governance-console/src ./apps/governance-console/src
COPY apps/governance-live ./apps/governance-live
WORKDIR /repo/apps/governance-live
RUN npm run build

FROM alpine:3.25.0@sha256:69447917796609cfd4bc55d0e4989e311549510ca3c5ee4eb768e25dce5f78bc AS runtime
# Keep the matching musl runtime and Node binary without the package managers.
RUN apk add --no-cache libstdc++=15.2.0-r9 libgcc=15.2.0-r9
COPY --from=builder /usr/local/bin/node /usr/local/bin/node
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3006 HOSTNAME=0.0.0.0
COPY --from=builder /repo/apps/governance-live/.next/standalone ./
COPY --from=builder /repo/apps/governance-live/.next/static ./apps/governance-live/.next/static
RUN mkdir -p apps/governance-live/.next/cache && chown 65532:65532 apps/governance-live/.next/cache
USER 65532:65532
EXPOSE 3006
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s CMD wget -qO /dev/null "http://127.0.0.1:${PORT}/" || exit 1
CMD ["node", "apps/governance-live/server.js"]
