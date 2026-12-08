"use client";

import {
  ArrowRight,
  Check,
  Download,
  HandCoins,
  HelpCircle,
  PartyPopper,
  Undo2,
} from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { EmptyState } from "@/components/empty-state";
import { MemberAvatar } from "@/components/member-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDay, pluralise } from "@/lib/format";
import { computeLedger, eachDay, simplifyDebts } from "@/lib/money";
import { deleteSettlement } from "@/server/actions/settlements";
import { cn } from "cn";
import { BalanceBreakdown } from "./balance-breakdown";
import { BalanceChip, PageHeader, SectionTitle } from "./bits";
import { SettleSheet, type SettleTarget } from "./settle-sheet";
import { useTrip } from "./trip-provider";
import { useLedger } from "./use-ledger";

const NOW = "now";

export function BalancesView() {
  const { view, trip, money, day, me, memberById, isClosed } = useTrip();
  const ledger = useLedger();
  const days = React.useMemo(
    () => eachDay(trip.startDate, trip.endDate),
    [trip.startDate, trip.endDate],
  );
  const [asOf, setAsOf] = React.useState<string>(NOW);
  const [why, setWhy] = React.useState<string | null>(null);
  const [settle, setSettle] = React.useState<SettleTarget | null>(null);

  const atPoint = React.useMemo(() => {
    const result = computeLedger(ledger, asOf === NOW ? undefined : asOf);
    const balances = view.members.map((m) => result.balances.get(m.id)!);
    return {
      balances,
      transfers: simplifyDebts(balances.map((b) => ({ id: b.memberId, net: b.net }))),
      spent: ledger.expenses
        .filter((e) => asOf === NOW || e.spentOn <= asOf)
        .reduce((s, e) => s + e.amountMinor, 0),
    };
  }, [ledger, asOf, view.members]);

  const maxAbs = Math.max(1, ...atPoint.balances.map((b) => Math.abs(b.net)));
  const sliderIndex = asOf === NOW ? days.length : days.indexOf(asOf);
  const name = (id: string) =>
    id === me.id ? "You" : (memberById.get(id)?.displayName ?? "Someone");
  const pays = (id: string) => (id === me.id ? "pay" : "pays");

  async function undoPayment(id: string) {
    const res = await deleteSettlement({ tripId: trip.id, settlementId: id });
    if (!res.ok) toast.error(res.error);
    else toast.success("Payment removed");
  }

  return (
    <div>
      <PageHeader
        title="Balances"
        subtitle="Who's owed, who owes — and the fewest payments to settle up."
        actions={
          view.expenses.length > 0 && (
            <Button
              variant="outline"
              render={<a href={`/api/trips/${trip.id}/export?format=balances`} download />}
            >
              <Download /> CSV
            </Button>
          )
        }
      />

      {view.expenses.length === 0 ? (
        <EmptyState icon={<HandCoins />} title="Nothing to settle yet">
          Balances appear as soon as someone adds an expense.
        </EmptyState>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="flex flex-col gap-5 lg:col-span-7">
            {/* Point-in-time slider */}
            <section className="rounded-3xl border-2 border-ink bg-paper p-4 shadow-pop-sm">
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <label htmlFor="as-of" className="font-extrabold">
                  Balances as of
                </label>
                <span className="text-sm font-extrabold">
                  {asOf === NOW ? "Right now" : `${day(asOf)} · ${formatDay(asOf)}`}
                </span>
              </div>
              <input
                id="as-of"
                type="range"
                min={0}
                max={days.length}
                step={1}
                value={sliderIndex}
                onChange={(e) => {
                  const i = Number(e.target.value);
                  setAsOf(i >= days.length ? NOW : days[i]);
                }}
                aria-valuetext={asOf === NOW ? "Right now, all expenses" : `${day(asOf)}`}
                className="h-2 w-full cursor-pointer accent-cobalt"
              />
              <div className="mt-1 flex justify-between text-[11px] font-bold text-muted-foreground">
                <span>Day 1</span>
                <span>Day {days.length}</span>
                <span>Now</span>
              </div>
              <p className="mt-2 text-xs font-semibold text-muted-foreground">
                {money(atPoint.spent)} spent{" "}
                {asOf === NOW ? "in total" : `by the end of ${day(asOf)}`}. Slide to see how
                balances built up over the trip.
              </p>
            </section>

            {/* Net balances */}
            <section className="rounded-3xl border-2 border-ink bg-paper p-4 shadow-pop-sm">
              <SectionTitle>Everyone&apos;s balance</SectionTitle>
              <ul className="flex flex-col gap-1">
                {atPoint.balances.map((b) => {
                  const m = memberById.get(b.memberId)!;
                  const width = `${Math.round((Math.abs(b.net) / maxAbs) * 100)}%`;
                  return (
                    <li key={b.memberId}>
                      <button
                        type="button"
                        onClick={() => setWhy(b.memberId)}
                        className="group flex w-full items-center gap-3 rounded-2xl px-2 py-2 text-left hover:bg-muted"
                      >
                        <MemberAvatar
                          name={m.displayName}
                          color={m.color}
                          image={m.image}
                          size="md"
                          dimmed={asOf !== NOW && asOf < m.activeFrom}
                        />
                        <span className="flex min-w-0 flex-1 flex-col gap-1">
                          <span className="flex items-center gap-2">
                            <span className="flex min-w-0 flex-1 items-center gap-1.5 font-bold">
                              <span className="truncate">
                                {m.id === me.id ? "You" : m.displayName}
                              </span>
                              {asOf !== NOW && asOf < m.activeFrom && (
                                <span className="shrink-0 text-xs font-semibold text-muted-foreground">
                                  joins {day(m.activeFrom)}
                                </span>
                              )}
                            </span>
                            <BalanceChip net={b.net} />
                          </span>
                          <span className="relative h-2.5 w-full overflow-hidden rounded-full bg-cream">
                            <span
                              className={cn(
                                "absolute inset-y-0 left-0 rounded-full",
                                b.net >= 0 ? "bg-[#2fbf86]" : "bg-[#f06a92]",
                              )}
                              style={{ width }}
                            />
                          </span>
                          <span className="block text-[11px] font-semibold text-muted-foreground">
                            paid {money(b.paid)} · share {money(b.share)}
                          </span>
                        </span>
                        <HelpCircle
                          className="size-4 shrink-0 opacity-40 group-hover:opacity-80"
                          aria-hidden
                        />
                        <span className="sr-only">Show why</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-2 px-2 text-xs font-semibold text-muted-foreground">
                Tap anyone to see exactly which expenses make up their balance.
              </p>
            </section>
          </div>

          <div className="flex flex-col gap-5 lg:col-span-5">
            {/* Settlement plan */}
            <section className="rounded-3xl border-2 border-ink bg-pop-yellow p-4 shadow-pop">
              <div className="mb-3 flex items-start justify-between gap-2">
                <h2 className="text-lg font-extrabold">Settle up</h2>
                {atPoint.transfers.length > 0 &&
                  asOf === NOW &&
                  view.unsimplifiedCount > atPoint.transfers.length && (
                    <Badge variant="ink" tilt="right">
                      {pluralise(atPoint.transfers.length, "payment")} instead of{" "}
                      {view.unsimplifiedCount}
                    </Badge>
                  )}
              </div>
              {atPoint.transfers.length === 0 ? (
                <div className="flex flex-col items-center gap-2 py-4 text-center">
                  <PartyPopper className="size-8" />
                  <p className="font-extrabold">All square!</p>
                  <p className="text-sm font-semibold">
                    Nobody owes anybody{asOf === NOW ? "" : " at this point"}.
                  </p>
                </div>
              ) : (
                <ol className="flex flex-col gap-2.5">
                  {atPoint.transfers.map((t) => {
                    const from = memberById.get(t.fromId)!;
                    const to = memberById.get(t.toId)!;
                    const mine = t.fromId === me.id || t.toId === me.id;
                    return (
                      <li
                        key={`${t.fromId}-${t.toId}`}
                        className={cn(
                          "rounded-2xl border-2 border-ink bg-paper p-3",
                          mine && "ring-2 ring-cobalt ring-offset-2 ring-offset-pop-yellow",
                        )}
                      >
                        <div className="flex items-center gap-2">
                          <MemberAvatar
                            name={from.displayName}
                            color={from.color}
                            image={from.image}
                            size="sm"
                          />
                          <ArrowRight className="size-4 shrink-0" aria-hidden />
                          <MemberAvatar
                            name={to.displayName}
                            color={to.color}
                            image={to.image}
                            size="sm"
                          />
                          <span className="min-w-0 flex-1 text-sm font-bold">
                            {name(t.fromId)} {pays(t.fromId)} {name(t.toId)}
                          </span>
                          <span className="shrink-0 text-lg font-extrabold money">
                            {money(t.amountMinor)}
                          </span>
                        </div>
                        {asOf === NOW && (
                          <div className="mt-2.5 flex justify-end">
                            <Button
                              size="sm"
                              variant={mine ? "cobalt" : "outline"}
                              onClick={() => setSettle(t)}
                            >
                              <Check />{" "}
                              {to.upiId && trip.currency === "INR"
                                ? "Pay / mark paid"
                                : "Mark paid"}
                            </Button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ol>
              )}
              {atPoint.transfers.length > 0 && (
                <p className="mt-3 text-xs font-semibold">
                  Debts are netted across the whole group — including circular ones — so this is the
                  smallest number of payments that settles everyone exactly.
                </p>
              )}
              {isClosed && (
                <p className="mt-2 text-xs font-bold">
                  The trip is closed — payments can still be recorded.
                </p>
              )}
            </section>

            {/* Payment history */}
            <section className="rounded-3xl border-2 border-ink bg-paper p-4 shadow-pop-sm">
              <SectionTitle>Payments made</SectionTitle>
              {view.settlements.length === 0 ? (
                <p className="text-sm font-semibold text-muted-foreground">
                  No payments recorded yet. When someone pays back, tap “Mark paid” above.
                </p>
              ) : (
                <ul className="flex flex-col divide-y-2 divide-hairline">
                  {view.settlements.map((s) => (
                    <li key={s.id} className="flex items-center gap-2 py-2.5 text-sm">
                      <span className="min-w-0 flex-1">
                        <span className="block font-bold">
                          {name(s.fromId)} paid {name(s.toId) === "You" ? "you" : name(s.toId)}
                        </span>
                        <span className="block text-xs font-semibold text-muted-foreground">
                          {formatDay(s.paidOn)}
                          {s.method && ` · ${s.method}`}
                        </span>
                      </span>
                      <span className="font-extrabold money">{money(s.amountMinor)}</span>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label={`Remove payment from ${name(s.fromId)} to ${name(s.toId)}`}
                        onClick={() => undoPayment(s.id)}
                      >
                        <Undo2 />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}

      <BalanceBreakdown
        memberId={why}
        open={Boolean(why)}
        onOpenChange={(o) => !o && setWhy(null)}
        asOf={asOf === NOW ? undefined : asOf}
      />
      <SettleSheet target={settle} onClose={() => setSettle(null)} />
    </div>
  );
}
