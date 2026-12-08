"use client";

import { ArrowDownLeft, ArrowUpRight, Ban } from "lucide-react";
import * as React from "react";
import { CategoryTile } from "@/components/icons";
import { MemberAvatar } from "@/components/member-avatar";
import { ResponsiveSheet } from "@/components/responsive-sheet";
import { computeLedger } from "@/lib/money";
import { cn } from "cn";
import { useTrip } from "./trip-provider";
import { useLedger } from "./use-ledger";

/**
 * "Why do I owe this?" — every line that makes up one person's balance:
 * what they paid, their share of each expense, payments, and the expenses
 * they were NOT charged for (and why).
 */
export function BalanceBreakdown({
  memberId,
  open,
  onOpenChange,
  asOf,
}: {
  memberId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Explain the balance as it stood at the end of this date (default: now). */
  asOf?: string;
}) {
  const { view, memberById, money, day, me } = useTrip();
  const ledger = useLedger();
  const computed = React.useMemo(() => computeLedger(ledger, asOf), [ledger, asOf]);
  const member = memberId ? memberById.get(memberId) : undefined;
  const balance = memberId ? computed.balances.get(memberId) : undefined;

  const lines = React.useMemo(() => {
    if (!memberId) return [];
    return view.expenses
      .filter((e) => computed.shares.has(e.id))
      .sort((a, b) =>
        a.spentOn === b.spentOn
          ? a.createdAt.localeCompare(b.createdAt)
          : a.spentOn.localeCompare(b.spentOn),
      )
      .map((e) => {
        const r = computed.shares.get(e.id)!;
        const share = r.shares.get(memberId) ?? 0;
        const paid = e.paidById === memberId ? e.amountMinor : 0;
        const excluded = r.excluded.find((x) => x.memberId === memberId);
        return { e, share, paid, excluded, effect: paid - share };
      })
      .filter((l) => l.share || l.paid || l.excluded);
  }, [view.expenses, computed, memberId]);

  const payments = memberId
    ? view.settlements.filter(
        (s) => (s.fromId === memberId || s.toId === memberId) && (!asOf || s.paidOn <= asOf),
      )
    : [];

  if (!member || !balance) return null;
  const isMe = member.id === me.id;
  const name = isMe ? "You" : member.displayName;

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title={
        balance.net === 0
          ? `${name} ${isMe ? "are" : "is"} all square`
          : `Why ${isMe ? "you" : name} ${
              balance.net < 0 ? (isMe ? "owe" : "owes") : isMe ? "get back" : "gets back"
            } ${money(Math.abs(balance.net))}`
      }
      description={
        asOf
          ? `As of the end of ${day(asOf)} — every expense and payment up to then.`
          : "Every expense and payment that adds up to this balance."
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            { label: "Paid for the group", value: balance.paid },
            { label: "Their share", value: -balance.share },
            { label: "Payments sent", value: balance.sent },
            { label: "Payments received", value: -balance.received },
          ].map((s) => (
            <div key={s.label} className="rounded-2xl border-2 border-ink bg-paper p-3">
              <div className="text-[11px] font-bold text-muted-foreground">{s.label}</div>
              <div className="text-lg font-extrabold money">
                {money(s.value, { sign: s.value !== 0 })}
              </div>
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between rounded-2xl border-2 border-ink bg-ink px-4 py-3 text-cream">
          <span className="flex items-center gap-2 font-bold">
            <MemberAvatar
              name={member.displayName}
              color={member.color}
              image={member.image}
              size="sm"
            />
            Net balance
          </span>
          <span className="text-xl font-extrabold money">{money(balance.net, { sign: true })}</span>
        </div>

        <ul className="flex flex-col divide-y-2 divide-hairline rounded-2xl border-2 border-ink bg-paper px-3">
          {lines.length === 0 && payments.length === 0 && (
            <li className="py-6 text-center text-sm font-semibold text-muted-foreground">
              Nothing yet — no expenses involve {isMe ? "you" : member.displayName}.
            </li>
          )}
          {lines.map(({ e, share, paid, excluded, effect }) => (
            <li key={e.id} className="flex items-center gap-3 py-2.5">
              <CategoryTile
                category={e.category}
                className={cn("size-9", excluded && "opacity-50")}
              />
              <div className="min-w-0 flex-1">
                <div className={cn("truncate font-bold", excluded && "text-muted-foreground")}>
                  {e.title}
                </div>
                <div className="text-xs font-semibold text-muted-foreground">
                  {day(e.spentOn)} · {money(e.amountMinor)} total
                  {paid > 0 && ` · paid it`}
                  {share > 0 && ` · share ${money(share)}`}
                </div>
                {excluded && (
                  <div className="mt-0.5 flex items-center gap-1 text-xs font-bold text-[#0b6b47]">
                    <Ban className="size-3.5" />
                    Not charged —{" "}
                    {excluded.reason === "not_joined_yet"
                      ? `joined ${day(member.activeFrom)}`
                      : `left after ${day(member.activeUntil!)}`}
                  </div>
                )}
              </div>
              <span
                className={cn(
                  "shrink-0 text-right font-extrabold money",
                  effect > 0 && "text-[#0b6b47]",
                  effect < 0 && "text-[#a8173f]",
                  effect === 0 && "text-muted-foreground",
                )}
              >
                {excluded ? "—" : money(effect, { sign: true })}
              </span>
            </li>
          ))}
          {payments.map((p) => {
            const sent = p.fromId === memberId;
            const other = memberById.get(sent ? p.toId : p.fromId);
            return (
              <li key={p.id} className="flex items-center gap-3 py-2.5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border-2 border-ink bg-pop-mint">
                  {sent ? (
                    <ArrowUpRight className="size-5" />
                  ) : (
                    <ArrowDownLeft className="size-5" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="font-bold">
                    {sent ? `Paid ${other?.displayName}` : `Received from ${other?.displayName}`}
                  </div>
                  <div className="text-xs font-semibold text-muted-foreground">
                    {day(p.paidOn)} · settle-up payment
                  </div>
                </div>
                <span
                  className={cn(
                    "shrink-0 font-extrabold money",
                    sent ? "text-[#0b6b47]" : "text-[#a8173f]",
                  )}
                >
                  {money(sent ? p.amountMinor : -p.amountMinor, { sign: true })}
                </span>
              </li>
            );
          })}
        </ul>
        <p className="text-xs font-medium text-muted-foreground">
          Net = paid − share + payments sent − payments received. Shares are split to the paisa, and
          any odd paisa goes to people in join order, so totals always match exactly.
        </p>
      </div>
    </ResponsiveSheet>
  );
}
