# syntax=docker/dockerfile:1
FROM node:20-bookworm-slim
WORKDIR /app

COPY package.json ./
RUN npm install --omit=dev

COPY server.js ./

ENV NODE_ENV=production
ENV COLLAB_PORT=3001
EXPOSE 3001

HEALTHCHECK --interval=10s --timeout=5s --start-period=10s --retries=8 \
  CMD node -e "fetch('http://127.0.0.1:3001/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
