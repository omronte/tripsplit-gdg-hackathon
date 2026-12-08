import { sql } from "drizzle-orm";
import { db } from "@/db";

export const dynamic = "force-dynamic";

/**
 * Azure App Service health check: 200 when the server and its database both
 * answer. `release` is the deployed commit (set by scripts/azure/startup.sh).
 */
export async function GET() {
  try {
    await db.execute(sql`select 1`);
    return Response.json(
      { ok: true, release: process.env.RELEASE ?? "dev" },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return Response.json({ ok: false }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
