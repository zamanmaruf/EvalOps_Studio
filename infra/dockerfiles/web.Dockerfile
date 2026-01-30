FROM node:20-alpine

WORKDIR /repo

COPY package.json pnpm-workspace.yaml ./
COPY apps/web/package.json ./apps/web/package.json

RUN corepack enable && pnpm install --filter @evalops/web...

COPY . .

WORKDIR /repo/apps/web

ENV PORT=3000
EXPOSE 3000

CMD ["pnpm", "dev", "--port", "3000", "--hostname", "0.0.0.0"]

