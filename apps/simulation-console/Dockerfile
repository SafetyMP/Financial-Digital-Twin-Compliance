FROM node:22-alpine@sha256:2dcba0c1231f6aeb65339ab6c76a46f4c1e5f697de5a48243abdcbf50edbc498 AS builder
WORKDIR /repo
ENV NEXT_TELEMETRY_DISABLED=1

COPY packages/console-shell/package.json packages/console-shell/package-lock.json ./packages/console-shell/
COPY packages/console-shell/src ./packages/console-shell/src
COPY packages/console-shell/assets ./packages/console-shell/assets
COPY packages/console-shell/tsconfig.json ./packages/console-shell/
RUN npm ci --ignore-scripts --legacy-peer-deps --prefix packages/console-shell

COPY apps/simulation-console/package.json apps/simulation-console/package-lock.json ./apps/simulation-console/
ARG NEXT_PUBLIC_ALERT_CONSOLE_URL=http://localhost:3000
ARG NEXT_PUBLIC_AUDIT_EXPLORER_URL=http://localhost:3002
ARG NEXT_PUBLIC_GRAPH_EXPLORER_URL=http://localhost:3003
ARG NEXT_PUBLIC_SIMULATION_CONSOLE_URL=http://localhost:3004
ARG NEXT_PUBLIC_REPORT_CONSOLE_URL=http://localhost:3005
ENV NEXT_PUBLIC_ALERT_CONSOLE_URL=$NEXT_PUBLIC_ALERT_CONSOLE_URL \
    NEXT_PUBLIC_AUDIT_EXPLORER_URL=$NEXT_PUBLIC_AUDIT_EXPLORER_URL \
    NEXT_PUBLIC_GRAPH_EXPLORER_URL=$NEXT_PUBLIC_GRAPH_EXPLORER_URL \
    NEXT_PUBLIC_SIMULATION_CONSOLE_URL=$NEXT_PUBLIC_SIMULATION_CONSOLE_URL \
    NEXT_PUBLIC_REPORT_CONSOLE_URL=$NEXT_PUBLIC_REPORT_CONSOLE_URL

WORKDIR /repo/apps/simulation-console
RUN --mount=type=cache,id=finance-console-npm,target=/root/.npm npm ci --ignore-scripts --prefer-offline
COPY apps/simulation-console/ ./
RUN npm run build

FROM alpine:3.25.0@sha256:69447917796609cfd4bc55d0e4989e311549510ca3c5ee4eb768e25dce5f78bc AS runtime
# Keep the matching musl runtime and Node binary without the package managers.
RUN apk add --no-cache libstdc++=15.2.0-r9 libgcc=15.2.0-r9
COPY --from=builder /usr/local/bin/node /usr/local/bin/node
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
COPY --from=builder /repo/apps/simulation-console/.next/standalone ./
COPY --from=builder /repo/apps/simulation-console/.next/static ./apps/simulation-console/.next/static
COPY --from=builder /repo/apps/simulation-console/public ./apps/simulation-console/public
COPY packages/console-shell/assets/fonts/LICENSE.txt ./apps/simulation-console/public/licenses/IBM-Plex-Sans.txt
RUN mkdir -p apps/simulation-console/.next/cache && chown 65532:65532 apps/simulation-console/.next/cache
USER 65532:65532
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s CMD wget -qO /dev/null "http://127.0.0.1:${PORT}/" || exit 1
CMD ["node", "apps/simulation-console/server.js"]
