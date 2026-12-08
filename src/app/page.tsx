import {
  ArrowRight,
  ChartPie,
  HandCoins,
  Map as MapIcon,
  Radio,
  Sparkles,
  TrainFront,
  UserPlus,
} from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SiteHeader } from "@/components/site-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { startDemo } from "@/server/actions/auth";
import { getSessionUser } from "@/server/session";

const FEATURES = [
  {
    icon: MapIcon,
    title: "Real routes, not A→B",
    body: "Any number of stops. Drag to reorder, drop a new stop in the middle, pick train, cab, bus, flight, bike or walk for every leg — with times, stays, notes and a live map.",
    color: "bg-pop-sky",
  },
  {
    icon: UserPlus,
    title: "Late joiners, early leavers",
    body: "Joined on Day 4? You're not charged for Day 1 dinners. Left early? Nothing after your last day. Admins can still include someone on purpose.",
    color: "bg-pop-mint",
  },
  {
    icon: Radio,
    title: "Everyone, live",
    body: "Invite by link, code or QR. Changes show up on everyone's phone instantly, and two people editing at once never overwrite each other.",
    color: "bg-pop-yellow",
  },
  {
    icon: HandCoins,
    title: "Fewest payments to settle",
    body: "Debts are netted across the whole group — circular ones too — into the minimum number of payments. Pay with UPI and mark it done.",
    color: "bg-pop-pink",
  },
  {
    icon: ChartPie,
    title: "The trip, in numbers",
    body: "Close the trip for a report: total and per-person spend, categories, day-by-day trend, and who paid vs who actually consumed.",
    color: "bg-pop-lilac",
  },
  {
    icon: Sparkles,
    title: "Exact to the paisa",
    body: "Splits always add up to the total — equal, exact amounts, shares or percentages — and every balance comes with a “why?” breakdown.",
    color: "bg-tangerine",
  },
];

function HeroCard() {
  return (
    <div className="relative mx-auto w-full max-w-md" aria-hidden>
      <div className="absolute -top-5 right-2 h-10 w-28 rotate-6 border border-ink/20 bg-pop-yellow/70" />
      <div className="-rotate-2 rounded-[30px] border border-ink/20 bg-paper p-5 shadow-pop-lg">
        <div className="flex items-start justify-between border-b border-hairline pb-4">
          <div>
            <p className="text-xs font-bold tracking-[0.18em] text-muted-foreground uppercase">
              Rajasthan · Day 4
            </p>
            <p className="mt-1 font-heading text-2xl font-bold">The Rajasthan chapter</p>
          </div>
          <span className="rounded-full bg-pop-mint px-3 py-1 text-xs font-bold">On the road</span>
        </div>
        <div className="mt-5 grid grid-cols-[1fr_auto] items-end gap-4">
          <div>
            <p className="text-sm font-semibold text-muted-foreground">Your travel balance</p>
            <p className="mt-1 font-heading text-5xl font-bold text-cobalt">₹4,900</p>
            <p className="mt-1 text-sm font-semibold">to receive at the end</p>
          </div>
          <div className="size-24 rounded-full border-[10px] border-pop-lilac border-r-pop-yellow bg-cream" />
        </div>
      </div>
      <div className="mx-5 -mt-3 rotate-1 rounded-2xl border border-ink/20 bg-[#d9e7df] p-4 shadow-pop">
        <div className="grid grid-cols-[auto_1fr_auto] items-center gap-3 text-sm font-bold">
          <span className="flex size-9 items-center justify-center rounded-full bg-cobalt text-paper">
            <TrainFront className="size-4" />
          </span>
          <div>
            <p>Delhi → Jaipur → Ajmer</p>
            <p className="mt-0.5 text-xs font-semibold text-muted-foreground">
              Train · Cab · 3 stops
            </p>
          </div>
          <span className="font-heading text-xl">→ Udaipur</span>
        </div>
      </div>
      <Badge
        variant="pink"
        tilt="right"
        className="absolute -top-2 -left-5 h-8 px-3 text-sm shadow-pop-xs"
      >
        Neha joined on Day 4
      </Badge>
    </div>
  );
}

export default async function Home() {
  const user = await getSessionUser();
  if (user) redirect("/trips");

  return (
    <>
      <SiteHeader user={null} />
      <main id="main" tabIndex={-1} className="flex-1">
        <section className="mx-auto grid w-full max-w-6xl items-center gap-12 px-4 pt-8 pb-20 sm:px-6 lg:grid-cols-[1.08fr_0.92fr] lg:pt-16">
          <div>
            <div className="mb-5 flex items-center gap-3 text-xs font-bold tracking-[0.16em] text-cobalt uppercase">
              <span className="h-px w-10 bg-cobalt" />
              The group travel companion
            </div>
            <h1 className="max-w-2xl font-heading text-5xl leading-[0.98] font-bold tracking-[-0.04em] sm:text-6xl lg:text-[4.8rem]">
              Every stop.
              <br />
              Every shared cost.
              <br />
              <span className="text-tangerine italic">One clear ending.</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-8 font-medium text-muted-foreground">
              Build the route together, keep the group ledger close, and settle without guesswork —
              including the friends who arrive halfway through the story.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <form action={startDemo}>
                <Button type="submit" size="lg">
                  <Sparkles /> Try the demo trip
                </Button>
              </form>
              <Button
                size="lg"
                variant="outline"
                render={<Link href="/signin?callbackUrl=/trips/new" />}
              >
                Plan your own <ArrowRight />
              </Button>
            </div>
            <p className="mt-3 text-sm font-semibold text-muted-foreground">
              No account is needed for the Rajasthan demo.
            </p>
          </div>
          <HeroCard />
        </section>

        <section className="border-y border-ink/20 bg-paper/80 py-16">
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
            <h2 className="font-heading text-3xl font-bold tracking-tight sm:text-4xl">
              A travel journal that keeps accounts
            </h2>
            <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((f) => (
                <li
                  key={f.title}
                  className="rounded-[22px] border border-ink/15 bg-cream p-5 shadow-pop-sm"
                >
                  <span
                    className={`mb-3 flex size-11 items-center justify-center rounded-2xl border-2 border-ink ${f.color}`}
                  >
                    <f.icon className="size-5" strokeWidth={2.4} />
                  </span>
                  <h3 className="text-lg font-extrabold">{f.title}</h3>
                  <p className="mt-1 text-sm font-semibold text-muted-foreground">{f.body}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6">
          <div className="flex flex-col items-start gap-5 rounded-[28px] border border-ink/20 bg-[#df9a72] p-6 shadow-pop-lg sm:flex-row sm:items-center sm:justify-between sm:p-10">
            <div>
              <h2 className="text-3xl font-extrabold tracking-tight">Going somewhere soon?</h2>
              <p className="mt-1 font-semibold">
                Create a trip in under a minute and share the link with your group.
              </p>
            </div>
            <Button size="lg" variant="ink" render={<Link href="/signin?callbackUrl=/trips/new" />}>
              Start planning <ArrowRight />
            </Button>
          </div>
        </section>
      </main>
      <footer className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 pb-10 text-sm font-semibold text-muted-foreground sm:px-6">
        <span>TripKhata — plan together, spend clearly.</span>
        <Link href="/privacy" className="underline">
          Privacy
        </Link>
      </footer>
    </>
  );
}
