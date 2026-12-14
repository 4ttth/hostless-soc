import { defineConfig } from "drizzle-kit";

// `npm run db:generate` turns db/schema.ts changes into SQL under migrations/.
// Apply with `npm run db:migrate` (local) or `npm run db:migrate:remote`.
export default defineConfig({
  dialect: "sqlite",
  schema: "./db/schema.ts",
  out: "./migrations",
});
