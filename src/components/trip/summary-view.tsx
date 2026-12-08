"use client";

import { ArrowRight, Lock, LockOpen, PieChart as PieIcon, Printer, Trophy } from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { toast } from "sonner";
import { ConfirmSheet } from "@/components/confirm-sheet";
import { EmptyState } from "@/components/empty-state";
import { MemberAvatar } from "@/components/member-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateRange, pluralise } from "@/lib/format";
import { analyseTrip } from "@/lib/money";
import { setTripStatus } from "@/server/actions/trips";
import { PageHeader, StatTile } from "./bits";
import { CategoryDonut, ChartCard, DayTrend, PaidVsConsumed, PersonCategories } from "./charts";
import { useTrip } from "./trip-provider";
import { useLedger } from "./use-ledger";

export function SummaryView() {
  const { view, trip, money, memberById, isAdmin, isClosed, me, day } = useTrip();
  const ledger = useLedger();
  const a = React.useMemo(
    () => analyseTrip(ledger, { startDate: trip.startDate, endDate: trip.endDate }),
    [ledger, trip.startDate, trip.endDate],
  );
  const [confirm, setConfirm] = React.useState<"close" | "reopen" | null>(null);
  // The report is meant to be shared or printed, so it uses real names ("(you)" only on screen).
  const name = (id: string) => (
    <>
      {memberById.get(id)?.displayName ?? "Someone"}
      {id === me.id && (
        <span className="font-semibold text-muted-foreground print:hidden"> (you)</span>
      )}
    </>
  );
  const activeDays = a.byDay.filter((d) => d.amount > 0).length;
  // Only crown someone when they're strictly ahead: a tie gets no badge.
  const leader = (key: "share" | "paid") => {
    const [first, second] = [...a.perPerson].sort((x, y) => y[key] - x[key]);
    return first && first[key] > 0 && (!second || first[key] > second[key]) ? first : undefined;
  };
  const topSpender = leader("share");
  const topPayer = leader("paid");

  return (
    <div className="print:text-black">
      <PageHeader
        title={isClosed ? "Trip report" : "Insights"}
        subtitle={`${trip.name} · ${formatDateRange(trip.startDate, trip.endDate)} · ${pluralise(view.members.length, "person", "people")}`}
        actions={
          <div className="flex gap-2 print:hidden">
            {view.expenses.length > 0 && (
              <Button variant="outline" onClick={() => window.print()}>
                <Printer /> Save PDF
              </Button>
            )}
            {isAdmin &&
              (isClosed ? (
                <Button variant="outline" onClick={() => setConfirm("reopen")}>
                  <LockOpen /> Reopen
                </Button>
              ) : (
                <Button variant="ink" onClick={() => setConfirm("close")}>
                  <Lock /> Close trip
                </Button>
              ))}
          </div>
        }
      />

      {!isClosed && (
        <div className="mb-5 rounded-2xl border-2 border-ink bg-pop-yellow p-3.5 text-sm font-semibold print:hidden">
          {isAdmin
            ? "Live preview — numbers update as expenses come in. Close the trip when you're back to lock expenses and produce the final report."
            : "Live preview — the final report is produced when an admin closes the trip."}
        </div>
      )}

      {view.expenses.length === 0 ? (
        <EmptyState icon={<PieIcon />} title="No spending to analyse yet">
          Charts for categories, days and who paid what appear after the first expense.
        </EmptyState>
      ) : (
        <div className="flex flex-col gap-5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile
              label="Total trip cost"
              value={money(a.total)}
              hint={pluralise(view.expenses.length, "expense")}
              className="bg-pop-yellow"
            />
            <StatTile
              label="Per person (average)"
              value={money(Math.round(a.total / Math.max(1, view.members.length)))}
              hint={`across ${pluralise(view.members.length, "person", "people")}`}
            />
            <StatTile
              label="Per day (average)"
              value={money(Math.round(a.total / Math.max(1, activeDays)))}
              hint={`${pluralise(activeDays, "day")} with spending`}
            />
            <StatTile
              label="Biggest expense"
              value={a.biggestExpense ? money(a.biggestExpense.amount) : "—"}
              hint={a.biggestExpense?.title}
            />
          </div>

          <ChartCard
            title="Per-person spend"
            subtitle="What each person consumed (their share), what they paid, and where they stand."
          >
            <ul className="flex flex-col divide-y-2 divide-hairline">
              {a.perPerson.map((p) => {
                const m = memberById.get(p.memberId)!;
                return (
                  <li
                    key={p.memberId}
                    className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5"
                  >
                    <MemberAvatar name={m.displayName} color={m.color} image={m.image} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="block font-bold">{m.displayName}</span>
                      <span className="block text-xs font-semibold text-muted-foreground">
                        {[
                          m.activeFrom > trip.startDate && `joined ${day(m.activeFrom)}`,
                          m.activeUntil &&
                            m.activeUntil < trip.endDate &&
                            `left after ${day(m.activeUntil)}`,
                        ]
                          .filter(Boolean)
                          .join(" · ") || "whole trip"}
                      </span>
                    </span>
                    <span className="text-right text-xs font-semibold text-muted-foreground">
                      spent{" "}
                      <span className="text-base font-extrabold money text-ink">
                        {money(p.share)}
                      </span>
                      <span className="block">paid {money(p.paid)}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
            <div className="mt-3 flex flex-wrap gap-2">
              {topSpender && topSpender.share > 0 && (
                <Badge variant="lilac" tilt="left">
                  <Trophy /> Biggest share: {memberById.get(topSpender.memberId)?.displayName}
                </Badge>
              )}
              {topPayer && topPayer.paid > 0 && (
                <Badge variant="mint" tilt="right">
                  Paid the most: {memberById.get(topPayer.memberId)?.displayName}
                </Badge>
              )}
            </div>
          </ChartCard>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <ChartCard title="By category" subtitle="Where the money went.">
              <CategoryDonut data={a.byCategory} total={a.total} />
            </ChartCard>
            <ChartCard
              title="Paid vs consumed"
              subtitle="Blue: paid for the group. Orange: their own share."
            >
              <PaidVsConsumed data={a.perPerson} />
            </ChartCard>
          </div>

          <ChartCard
            title="Day by day"
            subtitle="Spending per trip day, split by category. Bookings count on the day they're dated."
          >
            <DayTrend data={a.byDay} />
          </ChartCard>

          <ChartCard title="Who spent on what" subtitle="Each person's share, by category.">
            <PersonCategories data={a.personCategory} />
          </ChartCard>

          <ChartCard
            title={isClosed ? "Final settlement" : "Settlement so far"}
            subtitle={
              a.transfers.length
                ? `${pluralise(a.transfers.length, "payment")} settles everyone${a.unsimplifiedCount > a.transfers.length ? ` — instead of ${a.unsimplifiedCount} if everyone paid back each person directly` : ""}.`
                : undefined
            }
            className="bg-pop-yellow"
          >
            {a.transfers.length === 0 ? (
              <p className="font-extrabold">Everyone is settled up. 🎉</p>
            ) : (
              <ol className="flex flex-col gap-2">
                {a.transfers.map((t) => (
                  <li
                    key={`${t.fromId}-${t.toId}`}
                    className="flex items-center gap-3 rounded-2xl border-2 border-ink bg-paper px-3 py-2.5"
                  >
                    <span className="flex-1 font-bold">
                      {name(t.fromId)} pays {name(t.toId)}
                    </span>
                    <span className="text-lg font-extrabold money">{money(t.amountMinor)}</span>
                  </li>
                ))}
              </ol>
            )}
            <Link
              href={`/t/${trip.id}/balances`}
              className="mt-3 inline-flex items-center gap-1 text-sm font-extrabold underline-offset-2 hover:underline print:hidden"
            >
              Record payments <ArrowRight className="size-4" />
            </Link>
          </ChartCard>
        </div>
      )}

      <ConfirmSheet
        open={confirm !== null}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={confirm === "close" ? "Close this trip?" : "Reopen this trip?"}
        confirmLabel={confirm === "close" ? "Close trip" : "Reopen trip"}
        destructive={false}
        onConfirm={async () => {
          const res = await setTripStatus(trip.id, confirm === "close" ? "closed" : "active");
          if (!res.ok) {
            toast.error(res.error);
            return false;
          }
          toast.success(
            confirm === "close" ? "Trip closed — here's the final report" : "Trip reopened",
          );
        }}
      >
        {confirm === "close"
          ? "Expenses and the route get locked and this report becomes final. People can still record payments, and an admin can reopen the trip any time."
          : "Everyone will be able to add and edit expenses and the route again."}
      </ConfirmSheet>
    </div>
  );
}
