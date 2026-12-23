# Cloud Run build. The server is started with tsx, so dev dependencies stay installed.
FROM node:22-slim
WORKDIR /app
RUN npm install -g bun
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . .
RUN npm run build
ENV NODE_ENV=production
CMD ["node_modules/.bin/tsx", "server.ts"]
