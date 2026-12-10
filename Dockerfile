FROM node:22-slim AS builder

WORKDIR /app
COPY package.json ./
RUN npm install --no-audit --no-fund

COPY index.html vite.config.ts tsconfig.json tsconfig.sw.json server.ts ./
COPY public ./public
COPY src ./src
COPY server ./server
RUN npm run build

FROM node:22-slim AS runtime

WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8080
ENV DATA_DIR=/tmp/data

COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund

COPY server.ts ./
COPY server ./server
COPY src/data ./src/data
COPY --from=builder /app/dist ./dist

RUN mkdir -p /tmp/data && chown -R node:node /app /tmp/data

USER node
EXPOSE 8080
CMD ["node", "--experimental-strip-types", "server.ts"]
