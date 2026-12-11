FROM node:20-alpine
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
RUN npm ci --workspace @documind/api --include-workspace-root
COPY apps/api apps/api
COPY tsconfig.base.json ./
RUN npm run build -w @documind/api
ENV NODE_ENV=production
EXPOSE 4000
CMD ["npm", "run", "start", "-w", "@documind/api"]
