"use client";

import { Download, Plus, Receipt, Search, X } from "lucide-react";
import * as React from "react";
import { EmptyState } from "@/components/empty-state";
import { CategoryIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CATEGORIES, CATEGORY_LABEL, type Category } from "@/lib/constants";
import { pluralise } from "@/lib/format";
import { cn } from "cn";
import { PageHeader } from "./bits";
import { ExpenseRow } from "./expense-row";
import { useTrip } from "./trip-provider";

type Who = "all" | "mine" | "paid";

export function ExpensesList() {
  const { view, trip, money, dayFull, openExpense, isClosed, me } = useTrip();
  const [query, setQuery] = React.useState("");
  const [category, setCategory] = React.useState<Category | null>(null);
  const [who, setWho] = React.useState<Who>("all");
  const [planned, setPlanned] = React.useState(false);

  const q = query.trim().toLowerCase();
  const filtered = view.expenses.filter(
    (e) =>
      (!q || e.title.toLowerCase().includes(q) || (e.notes ?? "").toLowerCase().includes(q)) &&
      (!category || e.category === category) &&
      (!planned || e.isPlanned) &&
      (who === "all" || (who === "paid" ? e.paidById === me.id : (e.shares[me.id] ?? 0) > 0)),
  );
  const filtering = Boolean(q || category || planned || who !== "all");

  const groups = React.useMemo(() => {
    const map = new Map<string, typeof filtered>();
    for (const e of filtered) {
      const list = map.get(e.spentOn) ?? [];
      list.push(e);
      map.set(e.spentOn, list);
    }
    return [...map.entries()];
  }, [filtered]);

  const filteredTotal = filtered.reduce((s, e) => s + e.amountMinor, 0);
  const myShareTotal = filtered.reduce((s, e) => s + (e.shares[me.id] ?? 0), 0);

  const chip = (on: boolean) =>
    cn(
      "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border-2 border-ink px-3 text-sm font-bold transition-colors",
      on ? "bg-ink text-cream" : "bg-paper hover:bg-cream",
    );

  return (
    <div>
      <PageHeader
        title="Expenses"
        subtitle={
          view.expenses.length
            ? `${pluralise(view.expenses.length, "expense")} · ${money(view.totalSpend)} total`
            : "Everything the group spends, in one place"
        }
        actions={
          <>
            {view.expenses.length > 0 && (
              <Button
                variant="outline"
                render={<a href={`/api/trips/${trip.id}/export?format=csv`} download />}
              >
                <Download /> CSV
              </Button>
            )}
            {!isClosed && (
              <Button className="hidden lg:inline-flex" onClick={() => openExpense()}>
                <Plus /> Add expense
              </Button>
            )}
          </>
        }
      />

      {view.expenses.length > 0 && (
        <div className="mb-5 flex flex-col gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 opacity-60" />
            <Input
              aria-label="Search expenses"
              placeholder="Search expenses"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="pl-10"
            />
          </div>
          <div
            className="-mx-4 scrollbar-none flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0"
            role="group"
            aria-label="Filters"
          >
            {(["all", "mine", "paid"] as Who[]).map((w) => (
              <button
                key={w}
                type="button"
                aria-pressed={who === w}
                onClick={() => setWho(w)}
                className={chip(who === w)}
              >
                {w === "all" ? "Everyone" : w === "mine" ? "My share" : "I paid"}
              </button>
            ))}
            <span className="mx-1 w-0.5 shrink-0 self-stretch rounded bg-hairline" aria-hidden />
            {CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={category === c}
                onClick={() => setCategory(category === c ? null : c)}
                className={chip(category === c)}
              >
                <CategoryIcon category={c} className="size-4" /> {CATEGORY_LABEL[c]}
              </button>
            ))}
            <button
              type="button"
              aria-pressed={planned}
              onClick={() => setPlanned(!planned)}
              className={chip(planned)}
            >
              Booked in advance
            </button>
          </div>
          {filtering && (
            <div className="flex items-center justify-between gap-2 rounded-2xl border-2 border-ink bg-pop-yellow px-3.5 py-2 text-sm font-bold">
              <span>
                {pluralise(filtered.length, "match", "matches")} · {money(filteredTotal)}
                {myShareTotal > 0 && (
                  <span className="font-semibold"> · your share {money(myShareTotal)}</span>
                )}
              </span>
              <button
                type="button"
                className="inline-flex items-center gap-1 underline"
                onClick={() => {
                  setQuery("");
                  setCategory(null);
                  setWho("all");
                  setPlanned(false);
                }}
              >
                <X className="size-4" /> Clear
              </button>
            </div>
          )}
        </div>
      )}

      {view.expenses.length === 0 ? (
        <EmptyState
          icon={<Receipt />}
          title="No expenses yet"
          action={
            !isClosed && (
              <Button size="lg" onClick={() => openExpense()}>
                <Plus /> Add expense
              </Button>
            )
          }
        >
          Log costs as they happen, or add bookings (hotel, tickets, rentals) up front with the
          people who should pay. Late joiners are automatically left out of costs from before they
          joined.
        </EmptyState>
      ) : filtered.length === 0 ? (
        <EmptyState icon={<Search />} title="Nothing matches">
          Try a different search or clear the filters.
        </EmptyState>
      ) : (
        <div className="flex flex-col gap-5">
          {groups.map(([date, list]) => (
            <section key={date} aria-labelledby={`day-${date}`}>
              <div className="mb-2 flex items-baseline justify-between px-1">
                <h2 id={`day-${date}`} className="text-sm font-extrabold">
                  {dayFull(date)}
                </h2>
                <span className="text-sm font-bold money text-muted-foreground">
                  {money(list.reduce((s, e) => s + e.amountMinor, 0))}
                </span>
              </div>
              <div className="rounded-3xl border-2 border-ink bg-paper px-2 py-1 shadow-pop-sm">
                <div className="flex flex-col divide-y-2 divide-hairline">
                  {list.map((e) => (
                    <ExpenseRow key={e.id} expense={e} showDay={false} />
                  ))}
                </div>
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
