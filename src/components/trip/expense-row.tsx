"use client";

import { CalendarClock } from "lucide-react";
import { CategoryTile } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { formatMoney } from "@/lib/money";
import type { ExpenseView } from "@/server/trip-data";
import { cn } from "cn";
import { useTrip } from "./trip-provider";

/** What an expense means for the viewer: lent, owes a share, or not involved. */
export function useMyPart(expense: ExpenseView) {
  const { me, money } = useTrip();
  const myShare = expense.shares[me.id] ?? 0;
  const iPaid = expense.paidById === me.id;
  const lent = (iPaid ? expense.amountMinor : 0) - myShare;
  if (iPaid && lent > 0) return { text: `you lent ${money(lent)}`, tone: "gets" as const };
  if (!iPaid && myShare > 0) return { text: `your share ${money(myShare)}`, tone: "owes" as const };
  if (iPaid) return { text: "just you", tone: "none" as const };
  return { text: "not involved", tone: "none" as const };
}

export function ExpenseRow({
  expense,
  showDay = true,
}: {
  expense: ExpenseView;
  showDay?: boolean;
}) {
  const { me, memberById, money, day, openExpense } = useTrip();
  const payer = memberById.get(expense.paidById);
  const sharers = Object.keys(expense.shares);
  const people = sharers.length;
  const nameOf = (id: string) =>
    id === me.id ? "you" : (memberById.get(id)?.displayName ?? "someone");
  // Name one or two people ("for Jay", "for you & Ira"); count bigger groups.
  const splitText =
    people === 1 && sharers[0] === expense.paidById
      ? expense.paidById === me.id
        ? "for yourself"
        : "for themselves"
      : people <= 2
        ? `for ${sharers.map(nameOf).join(" & ")}`
        : `split ${people} ways`;
  const mine = useMyPart(expense);

  return (
    <button
      type="button"
      onClick={() => openExpense(expense.id)}
      className="flex w-full items-center gap-3 rounded-2xl px-2 py-2.5 text-left transition-colors hover:bg-muted focus-visible:bg-muted"
    >
      <CategoryTile category={expense.category} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate font-bold">{expense.title}</span>
          {expense.isPlanned && (
            <Badge variant="lilac" className="h-5 shrink-0 px-1.5 text-[10px]">
              <CalendarClock /> Booked
            </Badge>
          )}
        </span>
        <span className="block truncate text-xs font-semibold text-muted-foreground">
          {payer?.id === me.id ? "You" : (payer?.displayName ?? "Someone")} paid · {splitText}
          {showDay && ` · ${day(expense.spentOn)}`}
          {expense.originalCurrency && expense.originalAmountMinor != null && (
            <> · paid {formatMoney(expense.originalAmountMinor, expense.originalCurrency)}</>
          )}
        </span>
      </span>
      <span className="shrink-0 text-right">
        <span className="block font-extrabold money">{money(expense.amountMinor)}</span>
        <span
          className={cn(
            "block text-[11px] font-bold",
            mine.tone === "gets" && "text-[#0b6b47]",
            mine.tone === "owes" && "text-[#a8173f]",
            mine.tone === "none" && "text-muted-foreground",
          )}
        >
          {mine.text}
        </span>
      </span>
    </button>
  );
}
