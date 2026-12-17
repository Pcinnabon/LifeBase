# Web image: Caddy (HTTPS, reverse proxy to the backend) serving the built website.
# Build context is the repository root (see docker-compose.yml).

# Stage 1: build the website. VITE_* values are compiled into it and visible to every
# visitor, so they are build settings, never secrets.
FROM node:26-slim AS web-build
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY web/ ./
# TypeScript checks tests and showcase pages that import the shared design tokens.
COPY design/tokens.json /design/tokens.json
# The release's version (vite.config.ts reads ../version.txt).
COPY version.txt /version.txt
# The API client is generated from the committed schema at docs/api/openapi.json;
# the generated file is committed too, so the build does not need the schema.
ARG VITE_DEFAULT_LOCALE=en
ARG VITE_PRIVACY_CONTACT_EMAIL
# The commit and the release notes address, passed by the release workflow.
ARG VITE_BUILD_SHA
ARG VITE_CHANGELOG_URL
ENV VITE_DEFAULT_LOCALE=${VITE_DEFAULT_LOCALE} \
    VITE_PRIVACY_CONTACT_EMAIL=${VITE_PRIVACY_CONTACT_EMAIL} \
    VITE_BUILD_SHA=${VITE_BUILD_SHA} \
    VITE_CHANGELOG_URL=${VITE_CHANGELOG_URL}
RUN npm run build

# Stage 2: Caddy with the static files only (no Node.js, no sources).
FROM caddy:2-alpine
COPY deploy/caddy/Caddyfile /etc/caddy/Caddyfile
COPY --from=web-build /web/dist /srv
