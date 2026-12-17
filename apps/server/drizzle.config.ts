import { defineConfig } from 'drizzle-kit';

// Genera las migraciones SQL a partir del esquema: pnpm db:generar
export default defineConfig({
  dialect: 'sqlite',
  schema: './src/db/schema.ts',
  out: './drizzle',
});
