FROM oven/bun:1-alpine

WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --ignore-scripts

COPY tsconfig.json ./
COPY src ./src
COPY assets ./assets

RUN chown -R bun:bun /app
USER bun

ENV PORT=3000
EXPOSE 3000

CMD ["bun", "run", "src/index.ts"]
