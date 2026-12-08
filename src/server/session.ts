import "server-only";
import { and, eq } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "@/auth";
import { db } from "@/db";
import { members, trips, users, type Member, type Trip } from "@/db/schema";

export interface SessionUser {
  id: string;
  name: string;
  email: string | null;
  image: string | null;
  isGuest: boolean;
}

export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const session = await auth();
  if (!session?.user?.id) return null;
  // A sign-in cookie can outlive its user row (the database was moved or
  // reset). Treat that as signed out instead of failing on foreign keys.
  const [row] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.id, session.user.id))
    .limit(1);
  if (!row) return null;
  return {
    id: session.user.id,
    name: session.user.name ?? "Traveller",
    email: session.user.email ?? null,
    image: session.user.image ?? null,
    isGuest: session.user.isGuest,
  };
});

export async function requireUser(callbackUrl?: string): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) {
    redirect(`/signin${callbackUrl ? `?callbackUrl=${encodeURIComponent(callbackUrl)}` : ""}`);
  }
  return user;
}

/** For pages: the trip and the viewer's membership, or 404. */
export const getTripAccess = cache(async (tripId: string) => {
  const user = await requireUser(`/t/${tripId}`);
  const row = await db
    .select({ trip: trips, member: members })
    .from(members)
    .innerJoin(trips, eq(trips.id, members.tripId))
    .where(and(eq(members.tripId, tripId), eq(members.userId, user.id)))
    .limit(1);
  if (!row[0]) notFound();
  return { user, trip: row[0].trip, member: row[0].member };
});

export class ActionError extends Error {
  constructor(
    message: string,
    readonly code:
      | "unauthorized"
      | "forbidden"
      | "not_found"
      | "conflict"
      | "invalid"
      | "closed"
      | "unavailable" = "invalid",
  ) {
    super(message);
  }
}

/** For server actions: throws ActionError instead of redirecting. */
export async function assertMember(
  tripId: string,
  opts: { admin?: boolean; allowClosed?: boolean } = {},
): Promise<{ user: SessionUser; trip: Trip; member: Member }> {
  const user = await getSessionUser();
  if (!user) throw new ActionError("Please sign in again", "unauthorized");
  const row = await db
    .select({ trip: trips, member: members })
    .from(members)
    .innerJoin(trips, eq(trips.id, members.tripId))
    .where(and(eq(members.tripId, tripId), eq(members.userId, user.id)))
    .limit(1);
  if (!row[0]) throw new ActionError("You're not part of this trip", "forbidden");
  const { trip, member } = row[0];
  if (opts.admin && member.role !== "admin") {
    throw new ActionError("Only a trip admin can do that", "forbidden");
  }
  if (!opts.allowClosed && trip.status === "closed") {
    throw new ActionError("This trip is closed. An admin can reopen it to make changes.", "closed");
  }
  // Inside a trip, people are known by their name on that trip (activity feed, toasts).
  return { user: { ...user, name: member.displayName }, trip, member };
}
