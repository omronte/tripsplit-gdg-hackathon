import { sql } from "drizzle-orm";
import { database } from "@/db";
import { failed } from "@/server/api";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await database().execute(sql`select 1`);
    return Response.json({ ok: true, service: "TripSplit" });
  } catch (error) {
    return failed(error);
  }
}
