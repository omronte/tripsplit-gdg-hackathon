// Applies the drizzle/ migrations — the same files `npm run db:migrate` applies
// locally — before the server starts on Azure (see startup.sh). drizzle-kit is a
// dev tool and is not in the production bundle, so this uses drizzle-orm's own
// migrator, which records progress in the same drizzle.__drizzle_migrations table.
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

// Migrations need a direct connection: Neon's pooled one (PgBouncer in
// transaction mode) can break them. DATABASE_URL_UNPOOLED is the direct address.
const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) {
  console.error("migrate: DATABASE_URL_UNPOOLED / DATABASE_URL is not set");
  process.exit(1);
}
const sql = postgres(url, {
  max: 1,
  ssl: url.includes("localhost") ? false : "require",
  onnotice: () => {},
});
try {
  await migrate(drizzle(sql), {
    migrationsFolder: fileURLToPath(new URL("./drizzle", import.meta.url)),
  });
  console.log("migrate: database is up to date");
} finally {
  await sql.end();
}
