FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production

# Dependencies first: this layer stays cached while package*.json does not change
COPY package*.json ./
RUN npm ci --omit=dev

COPY src ./src

# Do not run as root inside the container
USER node
EXPOSE 3001
CMD ["node", "src/server.js"]
