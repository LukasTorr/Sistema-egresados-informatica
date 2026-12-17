# API del Sistema de Seguimiento de Egresados ICCI (NestJS + Prisma)
# Se construye desde la raíz del repositorio con docker compose (ver DESPLIEGUE.md).

# ---------- 1) Compilación ----------
FROM node:22-bookworm-slim AS compilacion
WORKDIR /app
# Prisma necesita OpenSSL para sus motores
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci

COPY . .
RUN npm run build

# ---------- 2) Imagen final ----------
FROM node:22-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production \
    PORT=3000 \
    CARPETA_ARCHIVOS=/app/uploads

# Se conservan las dependencias completas: Prisma CLI (migraciones) y ts-node (seed inicial)
COPY --from=compilacion /app/node_modules ./node_modules
COPY --from=compilacion /app/dist ./dist
COPY package.json package-lock.json prisma.config.ts tsconfig.json ./
COPY prisma ./prisma
COPY src/config ./src/config
COPY docker-entrypoint.sh ./

RUN sed -i 's/\r$//' docker-entrypoint.sh && chmod +x docker-entrypoint.sh \
    && mkdir -p /app/uploads && chown -R node:node /app/uploads

USER node
EXPOSE 3000
VOLUME ["/app/uploads"]

# Aplica las migraciones pendientes y luego inicia la API
ENTRYPOINT ["./docker-entrypoint.sh"]
CMD ["node", "dist/main"]
