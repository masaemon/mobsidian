# Development Dockerfile for mobsidian
FROM node:20-slim

WORKDIR /app

# Enable corepack for pnpm
RUN corepack enable && corepack prepare pnpm@latest --activate

# Copy dependency files
COPY package.json pnpm-lock.yaml* ./

# Install dependencies
RUN pnpm install --frozen-lockfile || pnpm install

# Copy source code
COPY . .

# Build
RUN pnpm build

# Set environment
ENV NODE_ENV=production

# Entry point
CMD ["node", "dist/index.js"]
