import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "@/env";
import * as schema from "./schema";

// Reuse one connection pool across hot reloads in development.
const globalForDb = globalThis as unknown as { pgClient?: postgres.Sql };

// Neon's pooled address ("-pooler") goes through PgBouncer in transaction mode,
// where named prepared statements can't be relied on across transactions.
const pooled = new URL(env.DATABASE_URL).hostname.includes("-pooler");

const client =
  globalForDb.pgClient ??
  postgres(env.DATABASE_URL, {
    max: 10,
    // Close connections idle for 20 s, so a serverless database (Neon) can
    // scale to zero between visits instead of being held awake.
    idle_timeout: 20,
    prepare: !pooled,
    // Hosted Postgres (Neon, Azure) requires TLS; local Postgres does not.
    ssl: env.DATABASE_URL.includes("localhost") ? false : "require",
  });

if (env.NODE_ENV !== "production") globalForDb.pgClient = client;

export const db = drizzle(client, { schema, casing: "snake_case" });
/** Raw postgres.js client (used for LISTEN/NOTIFY). */
export const pg = client;
export type Db = typeof db;
