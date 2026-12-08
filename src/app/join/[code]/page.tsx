import { and, asc, eq } from "drizzle-orm";
import { CalendarDays, MapPin, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { googleEnabled } from "@/auth";
import { db } from "@/db";
import { members, stops, trips } from "@/db/schema";
import { EmptyState } from "@/components/empty-state";
import { GoogleMark } from "@/components/google-mark";
import { GuestForm } from "@/components/guest-form";
import { JoinForm } from "@/components/join-form";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { formatDateRange, pluralise } from "@/lib/format";
import { normaliseJoinCode } from "@/lib/ids";
import { dateInZone } from "@/lib/money";
import { signInWithGoogle } from "@/server/actions/auth";
import { getSessionUser } from "@/server/session";

export const metadata: Metadata = { title: "Join a trip · TripKhata", robots: { index: false } };

export default async function JoinPage({ params }: PageProps<"/join/[code]">) {
  const { code: raw } = await params;
  const code = normaliseJoinCode(decodeURIComponent(raw));
  const user = await getSessionUser();
  const [trip] = await db.select().from(trips).where(eq(trips.joinCode, code)).limit(1);

  if (!trip) {
    return (
      <>
        <SiteHeader user={user} />
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-md flex-1 px-4 pt-6 pb-16">
          <EmptyState
            icon={<MapPin />}
            title="This invite doesn't work"
            action={<Button render={<Link href={user ? "/trips" : "/"} />}>Go home</Button>}
          >
            The code “{code}” doesn&apos;t match any trip. It may have been reset by the trip admin
            — ask them for a fresh link.
          </EmptyState>
        </main>
      </>
    );
  }

  if (user) {
    const [mine] = await db
      .select({ id: members.id })
      .from(members)
      .where(and(eq(members.tripId, trip.id), eq(members.userId, user.id)))
      .limit(1);
    if (mine) redirect(`/t/${trip.id}`);
  }

  const [memberRows, stopRows] = await Promise.all([
    db
      .select({
        id: members.id,
        name: members.displayName,
        userId: members.userId,
        activeFrom: members.activeFrom,
      })
      .from(members)
      .where(eq(members.tripId, trip.id))
      .orderBy(asc(members.joinedAt)),
    db
      .select({ name: stops.name })
      .from(stops)
      .where(eq(stops.tripId, trip.id))
      .orderBy(asc(stops.position)),
  ]);
  const placeholders = memberRows.filter((m) => !m.userId);
  const today = dateInZone(new Date(), trip.timezone);
  const route = stopRows.map((s) => s.name);

  return (
    <>
      <SiteHeader user={user} />
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-lg flex-1 px-4 pt-2 pb-16">
        <div className="rounded-[28px] border-2 border-ink bg-paper shadow-pop-lg">
          <div className="rounded-t-[26px] border-b-2 border-ink bg-tangerine p-5 sm:p-6">
            <p className="text-sm font-bold">You&apos;re invited to</p>
            <h1 className="text-3xl leading-tight font-extrabold tracking-tight">{trip.name}</h1>
            <ul className="mt-3 flex flex-col gap-1 text-sm font-semibold">
              <li className="flex items-center gap-2">
                <MapPin className="size-4" /> {route.join(" → ")}
              </li>
              <li className="flex items-center gap-2">
                <CalendarDays className="size-4" /> {formatDateRange(trip.startDate, trip.endDate)}
              </li>
              <li className="flex items-center gap-2">
                <Users className="size-4" />{" "}
                {memberRows
                  .filter((m) => m.userId)
                  .map((m) => m.name)
                  .join(", ")}{" "}
                · {pluralise(memberRows.length, "person", "people")}
              </li>
            </ul>
          </div>
          <div className="p-5 sm:p-6">
            {!user ? (
              <div className="flex flex-col gap-5">
                <p className="font-semibold">Sign in to join — it takes a few seconds.</p>
                {googleEnabled && (
                  <form action={signInWithGoogle}>
                    <input type="hidden" name="callbackUrl" value={`/join/${code}`} />
                    <Button type="submit" variant="outline" size="lg" className="w-full">
                      <GoogleMark /> Continue with Google
                    </Button>
                  </form>
                )}
                <GuestForm callbackUrl={`/join/${code}`} cta="Next" />
              </div>
            ) : (
              <JoinForm
                code={code}
                defaultName={user.name}
                placeholders={placeholders.map((p) => ({ id: p.id, name: p.name }))}
                trip={{
                  startDate: trip.startDate,
                  endDate: trip.endDate,
                  today,
                  status: trip.status,
                }}
              />
            )}
          </div>
        </div>
      </main>
    </>
  );
}
