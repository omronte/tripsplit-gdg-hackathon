"use client";

import { AlertTriangle, CalendarDays, ChevronDown, Lock, RotateCcw, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";
import { CategoryIcon } from "@/components/icons";
import { MemberAvatar } from "@/components/member-avatar";
import { ResponsiveSheet } from "@/components/responsive-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  CATEGORIES,
  CATEGORY_COLOR,
  CURRENCIES,
  CATEGORY_LABEL,
  SPLIT_TYPE_LABEL,
  SPLIT_TYPES,
  type Category,
  type SplitType,
} from "@/lib/constants";
import {
  computeShares,
  convertMinor,
  isActiveOn,
  minorDigits,
  parseAmount,
  SplitError,
  toInputValue,
} from "@/lib/money";
import {
  createExpense,
  deleteExpense,
  restoreExpense,
  updateExpense,
} from "@/server/actions/expenses";
import type { ExpenseView, MemberView } from "@/server/trip-data";
import { cn } from "cn";
import { useTrip } from "./trip-provider";

const QUICK_TITLES: { title: string; category: Category }[] = [
  { title: "Dinner", category: "food" },
  { title: "Lunch", category: "food" },
  { title: "Hotel", category: "stay" },
  { title: "Cab", category: "transport" },
  { title: "Fuel", category: "transport" },
  { title: "Tickets", category: "activities" },
  { title: "Snacks", category: "food" },
];

interface FormState {
  /** Typed amount, in `currency`. */
  amount: string;
  /** Currency actually paid in; the trip currency unless it was paid abroad. */
  currency: string;
  /** 1 `currency` = rate × trip currency (decimal string). */
  rate: string;
  title: string;
  category: Category;
  spentOn: string;
  paidById: string;
  splitType: SplitType;
  /** null = automatic (everyone on the trip that day). */
  selected: string[] | null;
  values: Record<string, string>;
  isPlanned: boolean;
  stopId: string;
  notes: string;
}

function initialState(
  expense: ExpenseView | undefined,
  defaults: { spentOn: string; paidById: string; stopId?: string; isPlanned?: boolean },
  currency: string,
): FormState {
  if (!expense) {
    return {
      amount: "",
      currency,
      rate: "",
      title: "",
      category: "food",
      spentOn: defaults.spentOn,
      paidById: defaults.paidById,
      splitType: "equal",
      selected: null,
      values: {},
      isPlanned: defaults.isPlanned ?? false,
      stopId: defaults.stopId ?? "",
      notes: "",
    };
  }
  const values: Record<string, string> = {};
  for (const s of expense.splits) {
    if (s.value == null) continue;
    if (expense.splitType === "exact") values[s.memberId] = toInputValue(s.value, currency);
    else if (expense.splitType === "percent") values[s.memberId] = String(s.value / 100);
    else values[s.memberId] = String(s.value);
  }
  const foreign = expense.originalCurrency && expense.originalAmountMinor && expense.fxRate;
  return {
    amount: foreign
      ? toInputValue(expense.originalAmountMinor!, expense.originalCurrency!)
      : toInputValue(expense.amountMinor, currency),
    currency: foreign ? expense.originalCurrency! : currency,
    rate: foreign ? expense.fxRate! : "",
    title: expense.title,
    category: expense.category,
    spentOn: expense.spentOn,
    paidById: expense.paidById,
    splitType: expense.splitType,
    selected: expense.participantMode === "custom" ? expense.splits.map((s) => s.memberId) : null,
    values,
    isPlanned: expense.isPlanned,
    stopId: expense.stopId ?? "",
    notes: expense.notes ?? "",
  };
}

function currencySymbol(currency: string) {
  try {
    return (
      new Intl.NumberFormat("en-IN", { style: "currency", currency })
        .formatToParts(0)
        .find((p) => p.type === "currency")?.value ?? currency
    );
  } catch {
    return currency;
  }
}

export function ExpenseSheet() {
  const {
    view,
    trip,
    me,
    isAdmin,
    isClosed,
    expenseSheet,
    closeExpense,
    money,
    dayFull,
    defaultDate,
  } = useTrip();
  const router = useRouter();
  const editing = expenseSheet.expenseId
    ? view.expenses.find((e) => e.id === expenseSheet.expenseId)
    : undefined;
  const isEdit = Boolean(expenseSheet.expenseId);

  const [form, setForm] = React.useState<FormState>(() =>
    initialState(editing, { spentOn: defaultDate, paidById: me.id }, trip.currency),
  );
  const [baseVersion, setBaseVersion] = React.useState<number | null>(editing?.version ?? null);
  const [showMore, setShowMore] = React.useState(false);
  const [pending, startTransition] = React.useTransition();
  const [error, setError] = React.useState<string | null>(null);
  const amountRef = React.useRef<HTMLInputElement>(null);

  // Reset whenever the sheet opens for a (different) expense.
  const openKey = `${expenseSheet.open}-${expenseSheet.expenseId}`;
  const [lastKey, setLastKey] = React.useState(openKey);
  if (openKey !== lastKey) {
    setLastKey(openKey);
    if (expenseSheet.open) {
      setForm(
        initialState(
          editing,
          {
            spentOn: expenseSheet.defaults?.spentOn ?? defaultDate,
            paidById: me.id,
            stopId: expenseSheet.defaults?.stopId,
            isPlanned: expenseSheet.defaults?.isPlanned,
          },
          trip.currency,
        ),
      );
      setBaseVersion(editing?.version ?? null);
      setShowMore(
        Boolean(
          editing?.notes ||
          editing?.isPlanned ||
          editing?.stopId ||
          expenseSheet.defaults?.isPlanned,
        ),
      );
      setError(null);
    }
  }

  // Someone else changed (or deleted) this expense while it was open.
  const staleVersion = isEdit && editing && baseVersion !== null && editing.version !== baseVersion;
  const deletedElsewhere = isEdit && expenseSheet.open && !editing;

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const isForeign = form.currency !== trip.currency;
  const paidMinor = parseAmount(form.amount, form.currency);
  const amountMinor = !isForeign
    ? paidMinor
    : paidMinor && paidMinor > 0
      ? convertMinor(paidMinor, form.currency, trip.currency, form.rate)
      : paidMinor;

  // Pre-fill today's reference rate when someone switches currency (they can overwrite it).
  const [rateNote, setRateNote] = React.useState<string | null>(null);
  const [rateLoading, setRateLoading] = React.useState(false);
  async function pickCurrency(next: string) {
    setForm((f) => ({ ...f, currency: next, rate: next === trip.currency ? "" : f.rate }));
    setRateNote(null);
    if (next === trip.currency) return;
    setRateLoading(true);
    try {
      const res = await fetch(`/api/fx?from=${next}&to=${trip.currency}`);
      const data = (await res.json()) as { rate?: string; date?: string; error?: string };
      if (data.rate) {
        setForm((f) => (f.currency === next ? { ...f, rate: data.rate! } : f));
        setRateNote(
          `Reference rate${data.date ? ` from ${data.date}` : ""} (ECB). Change it to what you actually got.`,
        );
      } else {
        setRateNote(data.error ?? "Type the exchange rate you got.");
      }
    } catch {
      setRateNote("You're offline — type the exchange rate you got.");
    } finally {
      setRateLoading(false);
    }
  }
  const members = view.members;
  const activeIds = members.filter((m) => isActiveOn(m, form.spentOn)).map((m) => m.id);
  const selected = form.selected ?? activeIds;
  const isAuto = form.selected === null && form.splitType === "equal";

  function toggle(m: MemberView) {
    const active = isActiveOn(m, form.spentOn);
    const has = selected.includes(m.id);
    if (!has && !active && !isAdmin) return;
    const next = has ? selected.filter((id) => id !== m.id) : [...selected, m.id];
    set("selected", next);
  }

  // Build the split exactly as the server will, for a live preview.
  const digits = minorDigits(trip.currency);
  const splitsForEngine = selected.map((memberId) => {
    const raw = form.values[memberId] ?? "";
    let value: number | null = null;
    if (form.splitType === "exact") value = parseAmount(raw || "0", trip.currency) ?? -1;
    if (form.splitType === "shares") value = raw === "" ? 1 : Number(raw);
    if (form.splitType === "percent") value = raw === "" ? 0 : Math.round(Number(raw) * 100);
    return { memberId, value };
  });

  let preview: Map<string, number> | null = null;
  let previewError: string | null = null;
  if (amountMinor && amountMinor > 0) {
    try {
      const r = computeShares(
        {
          id: "draft",
          title: form.title,
          amountMinor,
          spentOn: form.spentOn,
          paidById: form.paidById,
          category: form.category,
          splitType: form.splitType,
          participantMode: isAuto ? "auto" : "custom",
          splits: isAuto ? [] : splitsForEngine,
        },
        members.map((m, order) => ({ ...m, name: m.displayName, order })),
      );
      preview = r.shares;
    } catch (e) {
      previewError = e instanceof SplitError ? e.message : "Check the split";
    }
  }

  const exactAssigned =
    form.splitType === "exact"
      ? splitsForEngine.reduce((s, x) => s + Math.max(0, x.value ?? 0), 0)
      : 0;
  const percentAssigned =
    form.splitType === "percent" ? splitsForEngine.reduce((s, x) => s + (x.value ?? 0), 0) : 0;

  function submit() {
    setError(null);
    if (!paidMinor || paidMinor <= 0) {
      setError("Enter an amount");
      amountRef.current?.focus();
      return;
    }
    if (!amountMinor || amountMinor <= 0) {
      setError(`Enter the exchange rate for ${form.currency}`);
      return;
    }
    if (form.spentOn < trip.startDate || form.spentOn > trip.endDate) {
      setError("Pick a day during the trip — it decides who shares the cost.");
      document.getElementById("spentOn")?.focus();
      return;
    }
    if (!form.title.trim()) {
      setError("What was it for?");
      return;
    }
    if (previewError) {
      setError(previewError);
      return;
    }
    const payload = {
      tripId: trip.id,
      title: form.title.trim(),
      amountMinor,
      originalAmountMinor: isForeign ? paidMinor : null,
      originalCurrency: isForeign ? form.currency : null,
      fxRate: isForeign ? form.rate.trim() : null,
      category: form.category,
      spentOn: form.spentOn,
      paidById: form.paidById,
      splitType: form.splitType,
      participantMode: isAuto ? ("auto" as const) : ("custom" as const),
      splits: isAuto ? [] : splitsForEngine,
      isPlanned: form.isPlanned,
      stopId: form.stopId || null,
      notes: form.notes,
    };
    startTransition(async () => {
      const res =
        isEdit && editing
          ? await updateExpense({
              ...payload,
              expenseId: editing.id,
              version: baseVersion ?? editing.version,
            })
          : await createExpense(payload);
      if (!res.ok) {
        setError(res.error);
        if (res.code === "conflict") router.refresh();
        return;
      }
      toast.success(isEdit ? "Expense updated" : `Added ${payload.title}`);
      closeExpense();
    });
  }

  function remove() {
    if (!editing) return;
    const id = editing.id;
    const title = editing.title;
    startTransition(async () => {
      const res = await deleteExpense({ tripId: trip.id, expenseId: id });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      closeExpense();
      toast(`Deleted ${title}`, {
        duration: 10_000,
        action: {
          label: "Undo",
          onClick: async () => {
            const r = await restoreExpense({ tripId: trip.id, expenseId: id });
            if (!r.ok) toast.error(r.error);
            else toast.success(`Restored ${title}`);
          },
        },
      });
    });
  }

  const readOnly = isClosed;
  const inactive = members.filter((m) => !isActiveOn(m, form.spentOn));

  return (
    <ResponsiveSheet
      open={expenseSheet.open}
      onOpenChange={(o) => (o ? null : closeExpense())}
      title={readOnly ? "Expense" : isEdit ? "Edit expense" : "Add expense"}
      description={readOnly ? "This trip is closed, so expenses are read-only." : undefined}
      footer={
        readOnly ? null : (
          <>
            {isEdit && editing && (
              <Button
                variant="outline"
                size="icon"
                onClick={remove}
                disabled={pending}
                aria-label="Delete expense"
              >
                <Trash2 />
              </Button>
            )}
            {error && (
              <p role="alert" className="min-w-0 flex-1 text-sm font-bold text-destructive">
                {error}
              </p>
            )}
            <Button
              className="ml-auto min-w-32"
              size="lg"
              onClick={submit}
              disabled={pending || Boolean(deletedElsewhere)}
            >
              {pending ? "Saving…" : isEdit ? "Save changes" : "Add expense"}
            </Button>
          </>
        )
      }
    >
      <fieldset disabled={readOnly || pending} className="flex flex-col gap-5">
        {staleVersion && (
          <div className="flex items-start gap-3 rounded-2xl border-2 border-ink bg-pop-yellow p-3 text-sm font-semibold">
            <AlertTriangle className="mt-0.5 size-5 shrink-0" />
            <div className="flex-1">
              Someone else just edited this expense. Load their version so nothing gets overwritten.
            </div>
            <Button
              size="sm"
              variant="outline"
              type="button"
              onClick={() => {
                setForm(
                  initialState(editing, { spentOn: defaultDate, paidById: me.id }, trip.currency),
                );
                setBaseVersion(editing!.version);
                setError(null);
              }}
            >
              <RotateCcw /> Load latest
            </Button>
          </div>
        )}
        {deletedElsewhere && (
          <div className="rounded-2xl border-2 border-ink bg-pop-pink p-3 text-sm font-semibold">
            Someone deleted this expense while you were looking at it.
          </div>
        )}

        {/* Amount */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2 rounded-3xl border-2 border-ink bg-paper px-4 py-3 shadow-pop-sm focus-within:shadow-pop">
            <span className="text-3xl font-extrabold text-muted-foreground" aria-hidden>
              {currencySymbol(form.currency)}
            </span>
            <label htmlFor="amount" className="sr-only">
              Amount in {form.currency}
            </label>
            <input
              id="amount"
              ref={amountRef}
              autoFocus={!isEdit}
              inputMode="decimal"
              placeholder="0"
              value={form.amount}
              onChange={(e) => set("amount", e.target.value.replace(/[^\d.,]/g, ""))}
              className="w-full min-w-0 bg-transparent text-4xl font-extrabold money outline-none placeholder:text-ink/25"
            />
            <label htmlFor="currency" className="sr-only">
              Currency paid in
            </label>
            <select
              id="currency"
              value={form.currency}
              onChange={(e) => pickCurrency(e.target.value)}
              className={cn(
                "h-9 shrink-0 rounded-full border-2 border-ink px-2 text-sm font-extrabold",
                isForeign ? "bg-pop-yellow" : "bg-cream",
              )}
            >
              {[trip.currency, ...CURRENCIES.filter((c) => c !== trip.currency)].map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          {isForeign && (
            <div className="flex flex-col gap-1.5 rounded-2xl border-2 border-ink bg-pop-yellow/40 p-3">
              <div className="flex flex-wrap items-center gap-2 text-sm font-bold">
                <label htmlFor="fx-rate">1 {form.currency} =</label>
                <Input
                  id="fx-rate"
                  inputMode="decimal"
                  className="h-9 w-28"
                  placeholder={rateLoading ? "Fetching…" : "Rate"}
                  value={form.rate}
                  onChange={(e) => set("rate", e.target.value.replace(/[^\d.]/g, ""))}
                />
                <span>{trip.currency}</span>
                <span className="ml-auto font-extrabold money">
                  {amountMinor && amountMinor > 0 ? `= ${money(amountMinor)}` : ""}
                </span>
              </div>
              {rateNote && (
                <p className="text-xs font-semibold text-muted-foreground">{rateNote}</p>
              )}
              <p className="text-xs font-semibold text-muted-foreground">
                Balances use the {trip.currency} amount. The {form.currency} amount is kept on the
                expense.
              </p>
            </div>
          )}
        </div>

        {/* Title + quick picks */}
        <div className="flex flex-col gap-2">
          <Label htmlFor="title" className="font-bold">
            What for?
          </Label>
          <Input
            id="title"
            placeholder="Dinner at Peacock Rooftop"
            value={form.title}
            onChange={(e) => set("title", e.target.value)}
            maxLength={80}
          />
          {!isEdit && (
            <div className="-mx-1 scrollbar-none flex gap-2 overflow-x-auto px-1 pt-1 pb-1">
              {QUICK_TITLES.map((q) => (
                <button
                  key={q.title}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, title: q.title, category: q.category }))}
                  className="shrink-0 press rounded-full border-2 border-ink bg-paper px-3 py-1 text-sm font-bold shadow-pop-xs"
                >
                  {q.title}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Category */}
        <div className="flex flex-col gap-2">
          <span className="text-sm font-bold">Category</span>
          <div
            className="grid grid-cols-3 gap-2 sm:grid-cols-6"
            role="radiogroup"
            aria-label="Category"
          >
            {CATEGORIES.map((c) => {
              const on = form.category === c;
              return (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => set("category", c)}
                  className={cn(
                    "flex flex-col items-center gap-1 rounded-2xl border-2 border-ink px-1 py-2 text-xs font-bold transition-transform",
                    on ? "-translate-y-0.5 shadow-pop-sm" : "bg-paper opacity-80 hover:opacity-100",
                    on && c === "transport" && "text-white",
                  )}
                  style={on ? { background: CATEGORY_COLOR[c] } : undefined}
                >
                  <CategoryIcon category={c} className="size-5" />
                  {CATEGORY_LABEL[c]}
                </button>
              );
            })}
          </div>
        </div>

        {/* Date + payer */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="spentOn" className="font-bold">
              When{" "}
              <span className="font-medium text-muted-foreground">· {dayFull(form.spentOn)}</span>
            </Label>
            <div className="relative">
              <CalendarDays className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2" />
              <Input
                id="spentOn"
                type="date"
                className="pl-10"
                min={trip.startDate}
                max={trip.endDate}
                aria-describedby="spentOn-hint"
                value={form.spentOn}
                onChange={(e) => e.target.value && set("spentOn", e.target.value)}
              />
            </div>
            <p id="spentOn-hint" className="text-xs font-medium text-muted-foreground">
              {form.spentOn < trip.startDate || form.spentOn > trip.endDate ? (
                <span className="font-bold text-destructive">
                  Pick a day during the trip — it decides who shares the cost.
                </span>
              ) : (
                <>Booked weeks ago? Use the day it&apos;s for — like a hotel&apos;s first night.</>
              )}
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-sm font-bold" id="paid-by-label">
              Paid by
            </span>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-labelledby="paid-by-label">
              {members.map((m) => {
                const on = form.paidById === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => set("paidById", m.id)}
                    className={cn(
                      "flex h-10 items-center gap-1.5 rounded-full border-2 border-ink pr-3 pl-0.5 text-sm font-bold",
                      on ? "bg-ink text-cream" : "bg-paper",
                    )}
                  >
                    <MemberAvatar
                      name={m.displayName}
                      color={m.color}
                      image={m.image}
                      size="sm"
                      className="border-[1.5px]"
                    />
                    {m.id === me.id ? "You" : m.displayName}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Split */}
        <div className="flex flex-col gap-3 rounded-3xl border-2 border-ink bg-paper p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-base font-extrabold">Split</span>
            <div
              className="flex rounded-full border-2 border-ink bg-cream p-0.5"
              role="tablist"
              aria-label="Split type"
            >
              {SPLIT_TYPES.map((t) => (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  aria-selected={form.splitType === t}
                  onClick={() => set("splitType", t)}
                  className={cn(
                    "rounded-full px-2.5 py-1 text-xs font-bold sm:px-3",
                    form.splitType === t ? "bg-ink text-cream" : "text-ink",
                  )}
                >
                  {t === "percent"
                    ? "%"
                    : SPLIT_TYPE_LABEL[t].replace(" amounts", "").replace("By ", "")}
                </button>
              ))}
            </div>
          </div>

          {isAuto && (
            <p className="text-sm font-medium text-muted-foreground">
              Split equally between everyone on the trip on {dayFull(form.spentOn)}. Tap people to
              change.
            </p>
          )}

          <ul className="flex flex-col divide-y-2 divide-hairline">
            {members
              .filter((m) => isActiveOn(m, form.spentOn) || selected.includes(m.id))
              .map((m) => {
                const on = selected.includes(m.id);
                const share = preview?.get(m.id);
                const outside = !isActiveOn(m, form.spentOn);
                return (
                  <li key={m.id} className="flex items-center gap-3 py-2">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={on}
                      onClick={() => toggle(m)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <span
                        className={cn(
                          "flex size-6 shrink-0 items-center justify-center rounded-md border-2 border-ink text-xs font-black",
                          on ? "bg-cobalt text-white" : "bg-paper",
                        )}
                        aria-hidden
                      >
                        {on ? "✓" : ""}
                      </span>
                      <MemberAvatar
                        name={m.displayName}
                        color={m.color}
                        image={m.image}
                        size="sm"
                        dimmed={!on}
                      />
                      <span className="min-w-0 truncate font-bold">
                        {m.id === me.id ? "You" : m.displayName}
                        {outside && (
                          <span className="ml-1.5 rounded-md border-2 border-ink bg-pop-yellow px-1 text-[11px]">
                            added by admin
                          </span>
                        )}
                      </span>
                    </button>
                    {on && form.splitType !== "equal" && (
                      <div className="relative w-28 shrink-0">
                        <Input
                          aria-label={`${m.displayName} ${form.splitType}`}
                          inputMode="decimal"
                          className="h-9 pr-7 text-right"
                          placeholder={form.splitType === "shares" ? "1" : "0"}
                          value={form.values[m.id] ?? ""}
                          onChange={(e) =>
                            set("values", {
                              ...form.values,
                              [m.id]: e.target.value.replace(/[^\d.]/g, ""),
                            })
                          }
                        />
                        <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs font-bold text-muted-foreground">
                          {form.splitType === "percent"
                            ? "%"
                            : form.splitType === "shares"
                              ? "×"
                              : ""}
                        </span>
                      </div>
                    )}
                    <span className="w-20 shrink-0 text-right text-sm font-extrabold money">
                      {on && share !== undefined ? money(share) : "—"}
                    </span>
                  </li>
                );
              })}
          </ul>

          {form.splitType === "exact" && amountMinor ? (
            <p
              className={cn(
                "text-sm font-bold",
                exactAssigned === amountMinor ? "text-ink" : "text-destructive",
              )}
            >
              {exactAssigned === amountMinor
                ? "Adds up exactly"
                : exactAssigned < amountMinor
                  ? `${money(amountMinor - exactAssigned)} left to assign`
                  : `${money(exactAssigned - amountMinor)} too much`}
            </p>
          ) : null}
          {form.splitType === "percent" && (
            <p
              className={cn(
                "text-sm font-bold",
                percentAssigned === 10000 ? "text-ink" : "text-destructive",
              )}
            >
              {(percentAssigned / 100).toFixed(digits ? 2 : 0).replace(/\.00$/, "")}% of 100%
            </p>
          )}

          {inactive.filter((m) => !selected.includes(m.id)).length > 0 && (
            <div className="flex flex-col gap-2 rounded-2xl bg-muted p-3">
              <span className="flex items-center gap-1.5 text-xs font-bold text-muted-foreground">
                <Lock className="size-3.5" /> Not on the trip that day, so not charged
              </span>
              <div className="flex flex-wrap gap-2">
                {inactive
                  .filter((m) => !selected.includes(m.id))
                  .map((m) => {
                    const reason =
                      form.spentOn < m.activeFrom
                        ? `joins ${dayFull(m.activeFrom).split(" · ")[0]}`
                        : `left after ${dayFull(m.activeUntil!).split(" · ")[0]}`;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        disabled={!isAdmin}
                        onClick={() => toggle(m)}
                        className={cn(
                          "flex items-center gap-1.5 rounded-full border-2 border-dashed border-ink/60 bg-paper py-0.5 pr-2.5 pl-0.5 text-xs font-bold",
                          isAdmin ? "hover:border-solid" : "cursor-not-allowed opacity-70",
                        )}
                        title={
                          isAdmin
                            ? `Include ${m.displayName} anyway`
                            : "Only an admin can include them"
                        }
                      >
                        <MemberAvatar name={m.displayName} color={m.color} size="xs" dimmed />
                        {m.displayName} · {reason}
                        {isAdmin && <span className="text-cobalt-deep">+ include</span>}
                      </button>
                    );
                  })}
              </div>
            </div>
          )}
        </div>

        {/* More options */}
        <button
          type="button"
          onClick={() => setShowMore((s) => !s)}
          className="flex items-center gap-1.5 self-start text-sm font-bold"
          aria-expanded={showMore}
        >
          <ChevronDown className={cn("size-4 transition-transform", showMore && "rotate-180")} />
          More options
        </button>
        {showMore && (
          <div className="flex flex-col gap-4">
            <label className="flex items-center justify-between gap-4 rounded-2xl border-2 border-ink bg-paper p-3">
              <span>
                <span className="block font-bold">Booked in advance</span>
                <span className="block text-xs font-medium text-muted-foreground">
                  A fixed cost like a hotel, rental or tickets
                </span>
              </span>
              <Switch
                checked={form.isPlanned}
                onCheckedChange={(v) => set("isPlanned", Boolean(v))}
              />
            </label>
            {view.stops.length > 0 && (
              <div className="flex flex-col gap-2">
                <Label htmlFor="stop" className="font-bold">
                  At stop <span className="font-medium text-muted-foreground">(optional)</span>
                </Label>
                <select
                  id="stop"
                  value={form.stopId}
                  onChange={(e) => set("stopId", e.target.value)}
                  className="h-11 rounded-xl border-2 border-ink bg-paper px-3 font-medium"
                >
                  <option value="">Not linked to a stop</option>
                  {view.stops.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="flex flex-col gap-2">
              <Label htmlFor="notes" className="font-bold">
                Notes
              </Label>
              <Textarea
                id="notes"
                placeholder="Anything worth remembering"
                value={form.notes}
                maxLength={500}
                onChange={(e) => set("notes", e.target.value)}
              />
            </div>
          </div>
        )}
      </fieldset>
    </ResponsiveSheet>
  );
}
