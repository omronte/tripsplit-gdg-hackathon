import "server-only";
import postgres from "postgres";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "./schema";

type Database = PostgresJsDatabase<typeof schema>;

const globalForDb = globalThis as typeof globalThis & {
  tripSplitDb?: Database;
  tripSplitSql?: ReturnType<typeof postgres>;
};

export function database(): Database {
  if (globalForDb.tripSplitDb) return globalForDb.tripSplitDb;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required to use persistent trip data.");
  const sql = postgres(url, { max: 4, idle_timeout: 20, prepare: false, ssl: "require" });
  const db = drizzle(sql, { schema });
  if (process.env.NODE_ENV !== "production") {
    globalForDb.tripSplitSql = sql;
    globalForDb.tripSplitDb = db;
  }
  return db;
}
