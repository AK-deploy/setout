# Build the web app and the server, then run them from a small image as a non-root user.
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.base.json vitest.config.ts ./
COPY shared ./shared
COPY server ./server
COPY web ./web
COPY eval ./eval
COPY examples ./examples
RUN npm run build

FROM node:22-slim AS run
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
ENV WEB_DIR=/app/dist/web DATA_DIR=/data PORT=8080
RUN mkdir -p /data && chown node:node /data
USER node
EXPOSE 8080
CMD ["node", "dist/server/server/index.js"]
