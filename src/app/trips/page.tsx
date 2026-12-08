import { CalendarDays, Lock, Plus, Sparkles, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { JoinCodeForm } from "@/components/join-code-form";
import { SiteHeader } from "@/components/site-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateRange, pluralise } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { requireUser } from "@/server/session";
import { listMyTrips } from "@/server/trip-data";

export const metadata: Metadata = { title: "Your trips · TripKhata" };

export default async function TripsPage() {
  const user = await requireUser("/trips");
  const trips = await listMyTrips(user.id);

  return (
    <>
      <SiteHeader user={user} />
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 sm:px-6">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-heading text-4xl font-bold tracking-tight">Your trip journal</h1>
            <p className="mt-1 font-semibold text-muted-foreground">
              Hi {user.name.split(" ")[0]} — where to next?
            </p>
          </div>
          <Button size="lg" render={<Link href="/trips/new" />}>
            <Plus strokeWidth={2.8} /> New trip
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="lg:col-span-8" aria-label="Trips">
            {trips.length === 0 ? (
              <EmptyState
                icon={<CalendarDays />}
                title="No trips yet"
                action={
                  <div className="flex flex-wrap justify-center gap-2">
                    <Button render={<Link href="/trips/new" />}>
                      <Plus /> Plan a trip
                    </Button>
                    <Button variant="outline" render={<Link href="/demo" />}>
                      <Sparkles /> Open the demo trip
                    </Button>
                  </div>
                }
              >
                Create a trip and invite your group with a link — or open the pre-filled Rajasthan
                demo to look around.
              </EmptyState>
            ) : (
              <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {trips.map((t) => (
                  <li key={t.id}>
                    <Link
                      href={`/t/${t.id}`}
                      className="flex h-full press flex-col gap-3 rounded-[22px] border border-ink/15 bg-paper p-5 shadow-pop-sm"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h2 className="text-xl leading-tight font-extrabold">{t.name}</h2>
                        {t.status === "closed" ? (
                          <Badge variant="ink">
                            <Lock /> Closed
                          </Badge>
                        ) : t.isDemo ? (
                          <Badge variant="yellow" tilt="right">
                            Demo
                          </Badge>
                        ) : null}
                      </div>
                      <p className="text-sm font-semibold text-muted-foreground">
                        {t.route.join(" → ")}
                      </p>
                      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 text-sm font-semibold">
                        <span className="flex items-center gap-3 text-muted-foreground">
                          <span className="inline-flex items-center gap-1">
                            <CalendarDays className="size-4" />{" "}
                            {formatDateRange(t.startDate, t.endDate)}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Users className="size-4" /> {t.memberCount}
                          </span>
                        </span>
                        <span
                          className={`rounded-full border-2 border-ink px-2.5 py-0.5 text-xs font-extrabold ${
                            t.myNet > 0 ? "bg-pop-mint" : t.myNet < 0 ? "bg-pop-pink" : "bg-paper"
                          }`}
                        >
                          {t.myNet > 0
                            ? `you get ${formatMoney(t.myNet, t.currency)}`
                            : t.myNet < 0
                              ? `you owe ${formatMoney(-t.myNet, t.currency)}`
                              : t.totalSpend
                                ? "settled"
                                : "no expenses yet"}
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-muted-foreground">
                        {formatMoney(t.totalSpend, t.currency)} spent ·{" "}
                        {pluralise(t.memberCount, "person", "people")} · you&apos;re{" "}
                        {t.role === "admin" ? "an admin" : "a member"}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <aside className="flex flex-col gap-5 lg:col-span-4">
            <section className="rounded-3xl border-2 border-ink bg-pop-yellow p-4 shadow-pop-sm">
              <h2 className="text-lg font-extrabold">Got an invite code?</h2>
              <p className="mb-3 text-sm font-semibold">Enter the 6-letter code a friend shared.</p>
              <JoinCodeForm />
            </section>
            {!trips.some((t) => t.isDemo) && (
              <section className="rounded-3xl border-2 border-ink bg-paper p-4 shadow-pop-sm">
                <h2 className="text-lg font-extrabold">Just looking?</h2>
                <p className="mb-3 text-sm font-semibold text-muted-foreground">
                  Open a pre-filled Rajasthan trip with a late joiner, bookings and a settlement
                  plan.
                </p>
                <Button variant="outline" render={<Link href="/demo" />}>
                  <Sparkles /> Open demo trip
                </Button>
              </section>
            )}
          </aside>
        </div>
      </main>
    </>
  );
}
