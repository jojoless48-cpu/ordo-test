# ORDO Server. Vorher im Ordner app: npm run build:web
FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm i --no-save tsx@4
COPY server ./server
COPY web/public ./web/public
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8780
EXPOSE 8780
USER node
CMD ["npx", "tsx", "server/src/main.ts"]
