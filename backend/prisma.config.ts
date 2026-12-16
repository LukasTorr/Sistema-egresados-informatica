import path from 'node:path';
import { defineConfig } from 'prisma/config';
import { cargarEntorno } from './src/config/entorno';

// Prisma CLI (migrate, seed, studio) usa el mismo archivo que la API: .env o .env.production según NODE_ENV.
cargarEntorno();

export default defineConfig({
  schema: path.join('prisma', 'schema.prisma'),
  migrations: {
    path: path.join('prisma', 'migrations'),
    seed: 'ts-node prisma/seed.ts',
  },
});
