"use client";

import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Lock,
  Plus,
  Receipt,
  Share2,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { ModeIcon } from "@/components/icons";
import { MemberAvatar } from "@/components/member-avatar";
import { EmptyState } from "@/components/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { TRAVEL_MODE_SHORT } from "@/lib/constants";
import { dayNumber, formatDateRange, pluralise, timeAgo } from "@/lib/format";
import { cn } from "cn";
import { AssistantCard } from "./assistant-card";
import { BalanceChip, SectionTitle } from "./bits";
import { ExpenseRow } from "./expense-row";
import { useTrip } from "./trip-provider";

export interface ActivityItem {
  id: string;
  kind: string;
  summary: string;
  actorName: string | null;
  createdAt: string;
}

function TripClock() {
  const { trip, isClosed } = useTrip();
  if (isClosed)
    return (
      <Badge variant="ink">
        <Lock /> Trip closed
      </Badge>
    );
  const n = dayNumber(trip.startDate, trip.today);
  if (n < 1) {
    const days = 1 - n;
    return (
      <Badge variant="yellow" tilt="left">
        <CalendarDays /> Starts in {pluralise(days, "day")}
      </Badge>
    );
  }
  if (n > trip.dayCount)
    return (
      <Badge variant="lilac" tilt="left">
        Trip dates are over — time to settle
      </Badge>
    );
  return (
    <Badge variant="yellow" tilt="left">
      Day {n} of {trip.dayCount}
    </Badge>
  );
}

function HeroBalance() {
  const { view, me, money, isClosed, trip } = useTrip();
  const b = view.balances[me.id];
  const net = b?.net ?? 0;
  const myTransfers = view.transfers.filter((t) => t.fromId === me.id || t.toId === me.id);
  return (
    <section className="relative overflow-hidden rounded-[28px] border-2 border-ink bg-cobalt p-5 text-white shadow-pop sm:p-7">
      <div className="flex items-start justify-between gap-3">
        <div className="text-sm font-bold text-white/80">Your balance</div>
        <TripClock />
      </div>
      <div className="mt-2 text-lg font-bold">
        {net > 0
          ? "You get back"
          : net < 0
            ? "You owe"
            : view.expenses.length
              ? "You're all square"
              : "Nothing spent yet"}
      </div>
      <div className="text-[2.75rem] leading-none font-extrabold money tracking-tight sm:text-6xl">
        {money(Math.abs(net))}
      </div>
      <div className="mt-3 text-sm font-semibold text-white/80">
        {myTransfers.length === 0
          ? `${money(view.totalSpend)} spent by the group so far`
          : myTransfers
              .slice(0, 2)
              .map((t) =>
                t.fromId === me.id
                  ? `Pay ${view.members.find((m) => m.id === t.toId)?.displayName} ${money(t.amountMinor)}`
                  : `${view.members.find((m) => m.id === t.fromId)?.displayName} pays you ${money(t.amountMinor)}`,
              )
              .join(" · ") + (myTransfers.length > 2 ? ` · +${myTransfers.length - 2} more` : "")}
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        <Button variant="inverse" render={<Link href={`/t/${trip.id}/balances`} />}>
          {isClosed ? "Settlement plan" : "Balances & settle up"} <ArrowRight />
        </Button>
        {isClosed && (
          <Button variant="outline" render={<Link href={`/t/${trip.id}/summary`} />}>
            <Sparkles /> Trip report
          </Button>
        )}
      </div>
    </section>
  );
}

function RouteStrip() {
  const { view, trip } = useTrip();
  return (
    <section className="rounded-3xl border-2 border-ink bg-paper p-4 shadow-pop-sm">
      <SectionTitle
        action={
          <Link
            href={`/t/${trip.id}/route`}
            className="text-sm font-bold text-cobalt-deep underline-offset-2 hover:underline"
          >
            Edit route
          </Link>
        }
      >
        Route · {pluralise(view.stops.length, "stop")}
      </SectionTitle>
      <ol className="flex flex-wrap items-center gap-y-2" aria-label="Route">
        {view.stops.map((s, i) => (
          <li key={s.id} className="flex items-center">
            {i > 0 && (
              <span
                className="mx-1 inline-flex items-center gap-1 rounded-full border-[1.5px] border-ink bg-cream px-1.5 py-0.5 text-[11px] font-bold"
                title={s.modeFromPrev ? TRAVEL_MODE_SHORT[s.modeFromPrev] : "Mode not set"}
              >
                <ModeIcon mode={s.modeFromPrev} className="size-3.5" />
                <span className="sr-only">
                  by {s.modeFromPrev ? TRAVEL_MODE_SHORT[s.modeFromPrev] : "unknown mode"}, then
                </span>
              </span>
            )}
            <span
              className={cn(
                "rounded-full border-2 border-ink px-2.5 py-1 text-sm font-bold",
                i === 0 || i === view.stops.length - 1 ? "bg-pop-yellow" : "bg-paper",
              )}
            >
              {s.name}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function People() {
  const { view, trip, day, me } = useTrip();
  return (
    <section className="rounded-3xl border-2 border-ink bg-paper p-4 shadow-pop-sm">
      <SectionTitle
        action={
          <Link
            href={`/t/${trip.id}/people`}
            className="inline-flex items-center gap-1 text-sm font-bold text-cobalt-deep hover:underline"
          >
            <Share2 className="size-4" /> Invite
          </Link>
        }
      >
        {pluralise(view.members.length, "person", "people")}
      </SectionTitle>
      <ul className="flex flex-col gap-2.5">
        {view.members.map((m) => {
          const lateJoin = m.activeFrom > trip.startDate;
          const left = m.activeUntil !== null;
          return (
            <li key={m.id} className="flex items-center gap-3">
              <MemberAvatar name={m.displayName} color={m.color} image={m.image} size="sm" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 truncate font-bold">
                  {m.id === me.id ? `${m.displayName} (you)` : m.displayName}
                  {m.role === "admin" && (
                    <span className="text-[10px] font-extrabold tracking-wide text-muted-foreground uppercase">
                      admin
                    </span>
                  )}
                </div>
                {(lateJoin || left) && (
                  <div className="text-xs font-semibold text-muted-foreground">
                    {lateJoin && `joined ${day(m.activeFrom)}`}
                    {lateJoin && left && " · "}
                    {left && `left after ${day(m.activeUntil!)}`}
                  </div>
                )}
              </div>
              <BalanceChip net={view.balances[m.id]?.net ?? 0} size="sm" />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Budget() {
  const { view, trip, money } = useTrip();
  if (!trip.budgetMinor) return null;
  const pct = Math.min(100, Math.round((view.totalSpend / trip.budgetMinor) * 100));
  const over = view.totalSpend > trip.budgetMinor;
  return (
    <section className="rounded-3xl border-2 border-ink bg-paper p-4 shadow-pop-sm">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h2 className="text-lg font-extrabold">Budget</h2>
        <span className={cn("text-sm font-extrabold money", over && "text-destructive")}>
          {money(view.totalSpend)} / {money(trip.budgetMinor)}
        </span>
      </div>
      <Progress value={pct} aria-label="Budget used" />
      <p className="mt-2 text-xs font-semibold text-muted-foreground">
        {over
          ? `${money(view.totalSpend - trip.budgetMinor)} over budget`
          : `${money(trip.budgetMinor - view.totalSpend)} left · ${pct}% used`}
      </p>
    </section>
  );
}

function Activity({ items }: { items: ActivityItem[] }) {
  return (
    <section className="rounded-3xl border-2 border-ink bg-paper p-4 shadow-pop-sm">
      <SectionTitle>Activity</SectionTitle>
      {items.length === 0 ? (
        <p className="text-sm font-semibold text-muted-foreground">
          Changes from everyone show up here.
        </p>
      ) : (
        <ol className="flex flex-col gap-3">
          {items.map((a) => (
            <li key={a.id} className="flex gap-2.5 text-sm">
              <span className="mt-1.5 size-2 shrink-0 rounded-full border border-ink bg-tangerine" />
              <div className="min-w-0">
                <p className="font-semibold">{a.summary}</p>
                <time
                  dateTime={a.createdAt}
                  className="text-xs font-semibold text-muted-foreground"
                  suppressHydrationWarning
                >
                  {timeAgo(a.createdAt)}
                </time>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/** First-run checklist: disappears once the trip has a route, people and an expense. */
function GettingStarted() {
  const { view, trip, isClosed, openExpense } = useTrip();
  const steps = [
    {
      done: view.stops.length > 2,
      title: "Add the stops in between",
      body: "Pick how you travel each leg — you can reorder any time.",
      href: `/t/${trip.id}/route`,
      cta: "Plan route",
    },
    {
      done: view.members.length > 1,
      title: "Invite your group",
      body: "Share the link or code. People can join mid-trip too.",
      href: `/t/${trip.id}/people`,
      cta: "Invite",
    },
    {
      done: view.expenses.length > 0,
      title: "Add the first expense",
      body: "Hotels and tickets booked in advance count too.",
      onClick: () => openExpense(),
      cta: "Add expense",
    },
  ];
  if (isClosed || steps.every((s) => s.done)) return null;
  const doneCount = steps.filter((s) => s.done).length;
  return (
    <section
      aria-labelledby="getting-started"
      className="rounded-3xl border-2 border-ink bg-pop-yellow p-4 shadow-pop-sm sm:p-5"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id="getting-started" className="flex items-center gap-2 text-lg font-extrabold">
          <Sparkles className="size-5" /> Get the trip ready
        </h2>
        <span className="rounded-full border-2 border-ink bg-paper px-2.5 py-0.5 text-xs font-extrabold">
          {doneCount} of {steps.length}
        </span>
      </div>
      <ol className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
        {steps.map((s, i) => (
          <li
            key={s.title}
            className={cn(
              "flex flex-col gap-2 rounded-2xl border-2 border-ink bg-paper p-3",
              s.done && "opacity-60",
            )}
          >
            <span className="flex items-center gap-2 font-extrabold">
              {s.done ? (
                <CheckCircle2 className="size-5 shrink-0 text-[#0b6b47]" aria-label="Done" />
              ) : (
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full border-2 border-ink text-[11px]">
                  {i + 1}
                </span>
              )}
              <span className={cn(s.done && "line-through")}>{s.title}</span>
            </span>
            <span className="text-xs font-semibold text-muted-foreground">{s.body}</span>
            {!s.done &&
              (s.href ? (
                <Button
                  size="sm"
                  variant="outline"
                  className="mt-auto self-start"
                  render={<Link href={s.href} />}
                >
                  {s.cta} <ArrowRight />
                </Button>
              ) : (
                <Button size="sm" className="mt-auto self-start" onClick={s.onClick}>
                  <Plus /> {s.cta}
                </Button>
              ))}
          </li>
        ))}
      </ol>
    </section>
  );
}

export function Overview({ activity }: { activity: ActivityItem[] }) {
  const { view, trip, openExpense, isClosed } = useTrip();
  const recent = view.expenses.slice(0, 5);
  return (
    <div className="flex flex-col gap-5">
      <div className="hidden lg:block">
        <h1 className="text-4xl font-extrabold tracking-tight">{trip.name}</h1>
        <p className="mt-1 font-semibold text-muted-foreground">
          {formatDateRange(trip.startDate, trip.endDate)} · {pluralise(trip.dayCount, "day")} ·{" "}
          {trip.currency}
        </p>
      </div>
      {isClosed && (
        <div className="flex items-center gap-3 rounded-2xl border-2 border-ink bg-pop-mint p-3.5 font-semibold">
          <CheckCircle2 className="size-5 shrink-0" />
          <span className="flex-1 text-sm">
            This trip is closed. Expenses are locked — you can still record payments.
          </span>
          <Link href={`/t/${trip.id}/summary`} className="text-sm font-extrabold underline">
            Report
          </Link>
        </div>
      )}
      <GettingStarted />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="flex flex-col gap-5 lg:col-span-7">
          <HeroBalance />
          <AssistantCard />
          <section className="rounded-3xl border-2 border-ink bg-paper p-4 shadow-pop-sm">
            <SectionTitle
              action={
                view.expenses.length > 0 && (
                  <Link
                    href={`/t/${trip.id}/expenses`}
                    className="text-sm font-bold text-cobalt-deep hover:underline"
                  >
                    See all {view.expenses.length}
                  </Link>
                )
              }
            >
              Latest expenses
            </SectionTitle>
            {recent.length === 0 ? (
              <EmptyState
                icon={<Receipt />}
                title="No expenses yet"
                action={
                  !isClosed && (
                    <Button onClick={() => openExpense()}>
                      <Plus /> Add the first one
                    </Button>
                  )
                }
              >
                Add costs as they happen — or enter bookings like hotels and tickets up front.
              </EmptyState>
            ) : (
              <div className="-mx-2 flex flex-col">
                {recent.map((e) => (
                  <ExpenseRow key={e.id} expense={e} />
                ))}
              </div>
            )}
          </section>
          <RouteStrip />
        </div>
        <div className="flex flex-col gap-5 lg:col-span-5">
          <People />
          <Budget />
          <Activity items={activity} />
        </div>
      </div>
    </div>
  );
}
