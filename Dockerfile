# Builds the client, then runs API + static site + sandboxed runners in one image (needs python3 for the Python runner).
FROM node:22-slim AS client
WORKDIR /app/client
COPY client/package*.json ./
RUN npm ci
COPY client ./
RUN npm run build
FROM node:22-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3 && rm -rf /var/lib/apt/lists/*
WORKDIR /app/server
COPY server/package*.json ./
RUN npm ci --omit=dev
COPY server ./
COPY --from=client /app/client/dist /app/client/dist
ENV NODE_ENV=production PORT=4000
USER node
EXPOSE 4000
CMD ["node", "src/index.js"]
