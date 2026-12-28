# Frontend image for the timetable admin. Builds the Next.js standalone
# output (next.config.mjs sets output: "standalone"), then serves it with
# `next start`-equivalent `node server.js`. NEXT_PUBLIC_API_URL is a build
# arg so the browser-reachable backend URL is baked into the client bundle;
# per DD-019 the browser calls the backend directly (no proxy rewrite).
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts

FROM node:22-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ARG NEXT_PUBLIC_API_URL=http://localhost:8000
# For a site other people use; see .env.example.
ARG NEXT_PUBLIC_SITE_URL=http://localhost:3000
ARG NEXT_PUBLIC_OPERATOR=
ARG NEXT_PUBLIC_CONTACT_EMAIL=
ARG NEXT_PUBLIC_HOSTS=
ARG NEXT_PUBLIC_MAILER=
ARG NEXT_PUBLIC_GOOGLE_VERIFICATION=
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_PUBLIC_OPERATOR=$NEXT_PUBLIC_OPERATOR NEXT_PUBLIC_CONTACT_EMAIL=$NEXT_PUBLIC_CONTACT_EMAIL \
    NEXT_PUBLIC_HOSTS=$NEXT_PUBLIC_HOSTS NEXT_PUBLIC_MAILER=$NEXT_PUBLIC_MAILER \
    NEXT_PUBLIC_GOOGLE_VERIFICATION=$NEXT_PUBLIC_GOOGLE_VERIFICATION
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public

# Only node itself runs here. The package managers are weight and known holes.
RUN apk upgrade --no-cache && rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /opt/yarn* /usr/local/bin/yarn*
USER node
EXPOSE 3000
CMD ["node", "server.js"]
