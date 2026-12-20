FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json ./
# ws is pure JavaScript. Copy the lockfile-installed package from the build.
COPY node_modules/ws/ ./node_modules/ws/
COPY server/ ./server/
COPY src/arenas.js src/bots.js src/stance.js src/practice.js src/protocol.js src/match.js ./src/
COPY dist/ ./dist/
USER node
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4180
CMD ["node", "server/main.mjs"]
