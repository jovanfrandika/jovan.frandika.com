FROM node:18-alpine AS base

LABEL Developers="Jovan Frandika"

RUN npm i -g pnpm

FROM base AS dependencies

WORKDIR /app
COPY package.json pnpm-lock.yaml ./
RUN pnpm install

FROM base as build

WORKDIR /app
COPY . .
COPY --from=dependencies /app/node_modules ./node_modules
RUN pnpm build
RUN pnpm prune --prod

FROM base as deploy

WORKDIR /app
COPY --from=build /app/build ./build/
COPY --from=build /app/package.json .
COPY --from=build /app/node_modules ./node_modules

CMD ["node", "build/index.js"]
