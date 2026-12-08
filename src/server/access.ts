import "server-only";
import { and, eq } from "drizzle-orm";
import { database } from "@/db";
import { companions } from "@/db/schema";

export async function journeyMember(journeyId: string, personId: string) {
  const [member] = await database()
    .select()
    .from(companions)
    .where(and(eq(companions.journeyId, journeyId), eq(companions.personId, personId)))
    .limit(1);
  return member ?? null;
}
