import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { database } from "@/db";
import { people } from "@/db/schema";

const cookieName = "tripsplit_guest";

function signature(personId: string): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET must be set before guest sessions can be used.");
  return createHmac("sha256", secret).update(personId).digest("base64url");
}

export async function activePerson() {
  const raw = (await cookies()).get(cookieName)?.value;
  if (!raw) return null;
  const [personId, supplied, extra] = raw.split(".");
  if (!personId || !supplied || extra) return null;
  const expected = signature(personId);
  const left = Buffer.from(supplied);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;
  const [person] = await database().select().from(people).where(eq(people.id, personId)).limit(1);
  return person ?? null;
}

export async function setPersonCookie(personId: string) {
  (await cookies()).set(cookieName, `${personId}.${signature(personId)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 60,
  });
}
