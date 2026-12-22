# ORDO Server mit Web-App. Bauen: docker compose build (kein Vorbereiten nötig)
FROM node:22-alpine AS bauen
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY ai ./ai
COPY client ./client
COPY server ./server
COPY web ./web
RUN npm run build:web \
 && npx esbuild server/src/main.ts --bundle --packages=external --platform=node --target=node22 --format=esm --outfile=aus/server/src/main.js \
 && cp server/src/schema.sql aus/server/src/

# Laufen: nur Laufzeit-Pakete aus der festgeschriebenen Liste, kein Quelltext, keine Bauwerkzeuge
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8780
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=bauen /app/aus/server ./server
COPY --from=bauen /app/web/public ./web/public
EXPOSE 8780
USER node
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD wget -qO /dev/null http://127.0.0.1:8780/api/health || exit 1
CMD ["node", "server/src/main.js"]
