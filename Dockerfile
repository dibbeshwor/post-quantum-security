# The web checker needs Node 24+ (OpenSSL 3.5) to offer ML-KEM key shares.
FROM node:24-slim
WORKDIR /app
COPY package.json ./
COPY bin ./bin
COPY src ./src
COPY web ./web
ENV NODE_ENV=production PORT=8080
EXPOSE 8080
USER node
CMD ["node", "bin/pqready.js", "serve"]
