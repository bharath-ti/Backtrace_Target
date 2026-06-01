FROM node:20-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

FROM node:20-alpine AS runtime
WORKDIR /app

ARG COMMIT_SHA=unknown
ENV COMMIT_SHA=$COMMIT_SHA
ENV NODE_ENV=production

COPY --from=deps /app/node_modules ./node_modules
COPY --chown=node:node package.json ./package.json
COPY --chown=node:node src ./src
RUN mkdir -p /app/logs && chown -R node:node /app/logs

EXPOSE 3000
USER node
CMD ["node", "src/server.js"]
