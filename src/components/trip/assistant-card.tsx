"use client";

import { AlertTriangle, ArrowRight, CheckCircle2, Info, Lightbulb, Zap } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import { tripAssistant, type Tip, type TipTone } from "@/lib/assistant";
import { cn } from "cn";
import { useTrip } from "./trip-provider";

const TONE: Record<TipTone, { icon: typeof Info; className: string; label: string }> = {
  act: { icon: Zap, className: "bg-tangerine", label: "To do" },
  warn: { icon: AlertTriangle, className: "bg-pop-pink", label: "Heads up" },
  info: { icon: Lightbulb, className: "bg-pop-yellow", label: "Tip" },
  good: { icon: CheckCircle2, className: "bg-pop-mint", label: "All good" },
};

/**
 * "Trip assistant": next steps for the viewer, worked out from the trip's own
 * data by `tripAssistant` (src/lib/assistant.ts). No AI; amounts come from the ledger.
 */
export function AssistantCard() {
  const { view, trip, me, money, isClosed, openExpense } = useTrip();

  const tips = useMemo(
    () =>
      tripAssistant(
        {
          today: trip.today,
          startDate: trip.startDate,
          endDate: trip.endDate,
          closed: isClosed,
          budgetMinor: trip.budgetMinor,
          totalSpend: view.totalSpend,
          expenseCount: view.expenses.length,
          me: { id: me.id, role: me.role },
          members: view.members.map((m) => ({
            id: m.id,
            name: m.displayName,
            activeFrom: m.activeFrom,
            activeUntil: m.activeUntil,
          })),
          stops: view.stops.map((s) => ({
            name: s.name,
            modeFromPrev: s.modeFromPrev,
            arriveAt: s.arriveAt,
          })),
          net: Object.fromEntries(Object.entries(view.balances).map(([id, b]) => [id, b.net])),
          transfers: view.transfers,
        },
        money,
      ),
    [view, trip, me.id, me.role, money, isClosed],
  );

  if (tips.length === 0) return null;

  const href: Record<string, string> = {
    settle: `/t/${trip.id}/balances`,
    route: `/t/${trip.id}/route`,
    people: `/t/${trip.id}/people`,
    close: `/t/${trip.id}/settings`,
    report: `/t/${trip.id}/summary`,
  };

  return (
    <section
      aria-labelledby="assistant-title"
      className="rounded-3xl border-2 border-ink bg-paper p-4 shadow-pop-sm"
    >
      <h2 id="assistant-title" className="mb-1 flex items-center gap-2 text-lg font-extrabold">
        <Lightbulb className="size-5" /> Trip assistant
      </h2>
      <p className="mb-3 text-xs font-semibold text-muted-foreground">
        What needs you next, from the trip&apos;s own numbers.
      </p>
      <ul className="flex flex-col gap-2.5">
        {tips.map((tip) => (
          <TipRow
            key={tip.id}
            tip={tip}
            href={tip.action && tip.action.kind !== "expense" ? href[tip.action.kind] : undefined}
            onAction={tip.action?.kind === "expense" && !isClosed ? () => openExpense() : undefined}
          />
        ))}
      </ul>
    </section>
  );
}

function TipRow({ tip, href, onAction }: { tip: Tip; href?: string; onAction?: () => void }) {
  const tone = TONE[tip.tone];
  const Icon = tone.icon;
  return (
    <li className="flex gap-3 rounded-2xl border-2 border-ink bg-cream p-3">
      <span
        className={cn(
          "flex size-8 shrink-0 items-center justify-center rounded-full border-2 border-ink",
          tone.className,
        )}
        aria-hidden
      >
        <Icon className="size-4" strokeWidth={2.4} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-extrabold">
          <span className="sr-only">{tone.label}: </span>
          {tip.title}
        </p>
        {tip.body && (
          <p className="mt-0.5 text-sm font-semibold text-muted-foreground">{tip.body}</p>
        )}
        {tip.action && (href || onAction) && (
          <div className="mt-2">
            {href ? (
              <Button size="sm" variant="outline" render={<Link href={href} />}>
                {tip.action.label} <ArrowRight />
              </Button>
            ) : (
              <Button size="sm" variant="outline" onClick={onAction}>
                {tip.action.label} <ArrowRight />
              </Button>
            )}
          </div>
        )}
      </div>
    </li>
  );
}
