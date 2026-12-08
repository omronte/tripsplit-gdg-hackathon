"use client";

import { Lock, LockOpen, RefreshCw, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";
import { ConfirmSheet } from "@/components/confirm-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CURRENCIES } from "@/lib/constants";
import { formatDateRange } from "@/lib/format";
import { parseAmount, toInputValue } from "@/lib/money";
import { deleteTrip, regenerateJoinCode, setTripStatus, updateTrip } from "@/server/actions/trips";
import { PageHeader } from "./bits";
import { useTrip } from "./trip-provider";

function Field({
  id,
  label,
  children,
  hint,
}: {
  id: string;
  label: string;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id} className="font-bold">
        {label}
      </Label>
      {children}
      {hint && <p className="text-xs font-semibold text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function SettingsView() {
  const { trip, view, isAdmin, isClosed } = useTrip();
  const router = useRouter();
  const [form, setForm] = React.useState(() => ({
    name: trip.name,
    startDate: trip.startDate,
    endDate: trip.endDate,
    currency: trip.currency,
    budget: trip.budgetMinor ? toInputValue(trip.budgetMinor, trip.currency) : "",
  }));
  const [version, setVersion] = React.useState(trip.version);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();
  const [confirm, setConfirm] = React.useState<"close" | "reopen" | "code" | "delete" | null>(null);
  const [deleteText, setDeleteText] = React.useState("");

  const stale = trip.version !== version;
  const readOnly = !isAdmin || isClosed;
  const hasExpenses = view.expenses.length > 0;
  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));

  function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const budgetMinor = form.budget.trim() ? parseAmount(form.budget, form.currency) : null;
    if (form.budget.trim() && (!budgetMinor || budgetMinor <= 0))
      return setError("Budget should be a positive amount");
    if (form.endDate < form.startDate) return setError("End date can't be before the start");
    startTransition(async () => {
      const res = await updateTrip({
        tripId: trip.id,
        version,
        name: form.name,
        startDate: form.startDate,
        endDate: form.endDate,
        currency: form.currency,
        budgetMinor,
      });
      if (!res.ok) {
        setError(res.error);
        if (res.code === "conflict") router.refresh();
        return;
      }
      setVersion(version + 1);
      toast.success("Trip updated");
    });
  }

  return (
    <div className="max-w-2xl">
      <PageHeader
        title="Trip settings"
        subtitle={
          isAdmin ? "Only admins can change these." : "Only an admin can change trip settings."
        }
      />
      <form
        onSubmit={save}
        className="flex flex-col gap-5 rounded-3xl border-2 border-ink bg-paper p-4 shadow-pop-sm sm:p-6"
      >
        {stale && (
          <div className="flex items-center gap-2 rounded-2xl border-2 border-ink bg-pop-yellow p-3 text-sm font-semibold">
            <span className="flex-1">Someone else just changed these settings.</span>
            <button
              type="button"
              className="font-extrabold underline"
              onClick={() => {
                setForm({
                  name: trip.name,
                  startDate: trip.startDate,
                  endDate: trip.endDate,
                  currency: trip.currency,
                  budget: trip.budgetMinor ? toInputValue(trip.budgetMinor, trip.currency) : "",
                });
                setVersion(trip.version);
              }}
            >
              Load latest
            </button>
          </div>
        )}
        <fieldset disabled={readOnly || pending} className="flex flex-col gap-5">
          <Field id="trip-name" label="Trip name">
            <Input
              id="trip-name"
              value={form.name}
              maxLength={60}
              onChange={(e) => set("name", e.target.value)}
            />
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field id="trip-start" label="Start date">
              <Input
                id="trip-start"
                type="date"
                value={form.startDate}
                onChange={(e) => set("startDate", e.target.value)}
              />
            </Field>
            <Field id="trip-end" label="End date">
              <Input
                id="trip-end"
                type="date"
                min={form.startDate}
                value={form.endDate}
                onChange={(e) => set("endDate", e.target.value)}
              />
            </Field>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field
              id="trip-currency"
              label="Base currency"
              hint={hasExpenses ? "Locked once expenses exist." : undefined}
            >
              <select
                id="trip-currency"
                value={form.currency}
                disabled={hasExpenses}
                onChange={(e) => set("currency", e.target.value)}
                className="h-11 rounded-xl border-2 border-ink bg-paper px-3 text-base font-semibold disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-60 sm:text-sm"
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              id="trip-budget"
              label="Group budget (optional)"
              hint="Shows a progress bar on the trip overview."
            >
              <Input
                id="trip-budget"
                inputMode="decimal"
                placeholder="e.g. 50000"
                value={form.budget}
                onChange={(e) => set("budget", e.target.value.replace(/[^\d.]/g, ""))}
              />
            </Field>
          </div>
        </fieldset>
        {!readOnly && (
          <div className="flex items-center gap-3">
            {error && (
              <p role="alert" className="flex-1 text-sm font-bold text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" size="lg" className="ml-auto" disabled={pending}>
              {pending ? "Saving…" : "Save changes"}
            </Button>
          </div>
        )}
        {isClosed && isAdmin && (
          <p className="text-sm font-semibold text-muted-foreground">
            Reopen the trip to edit its details.
          </p>
        )}
      </form>

      {isAdmin && (
        <section className="mt-6 flex flex-col gap-3 rounded-3xl border-2 border-ink bg-paper p-4 shadow-pop-sm sm:p-6">
          <h2 className="text-lg font-extrabold">Admin actions</h2>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-hairline pb-3">
            <div>
              <div className="font-bold">{isClosed ? "Reopen trip" : "Close trip"}</div>
              <div className="text-sm font-semibold text-muted-foreground">
                {isClosed
                  ? "Unlock expenses and the route."
                  : "Lock expenses and produce the final report and settlement."}
              </div>
            </div>
            <Button
              variant={isClosed ? "outline" : "ink"}
              onClick={() => setConfirm(isClosed ? "reopen" : "close")}
            >
              {isClosed ? <LockOpen /> : <Lock />} {isClosed ? "Reopen" : "Close trip"}
            </Button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-hairline pb-3">
            <div>
              <div className="font-bold">Reset invite link</div>
              <div className="text-sm font-semibold text-muted-foreground">
                Current code <span className="font-mono font-extrabold">{trip.joinCode}</span> stops
                working.
              </div>
            </div>
            <Button variant="outline" onClick={() => setConfirm("code")}>
              <RefreshCw /> Reset
            </Button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="font-bold text-destructive">Delete trip</div>
              <div className="text-sm font-semibold text-muted-foreground">
                Removes the route, expenses and payments for everyone.
              </div>
            </div>
            <Button variant="destructive" onClick={() => setConfirm("delete")}>
              <Trash2 /> Delete
            </Button>
          </div>
        </section>
      )}

      <p className="mt-6 text-xs font-semibold text-muted-foreground">
        {formatDateRange(trip.startDate, trip.endDate)} · {trip.dayCount} days · time zone{" "}
        {trip.timezone}
      </p>

      <ConfirmSheet
        open={confirm === "close" || confirm === "reopen"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={confirm === "close" ? "Close this trip?" : "Reopen this trip?"}
        confirmLabel={confirm === "close" ? "Close trip" : "Reopen"}
        destructive={false}
        onConfirm={async () => {
          const res = await setTripStatus(trip.id, confirm === "close" ? "closed" : "active");
          if (!res.ok) {
            toast.error(res.error);
            return false;
          }
          if (confirm === "close") router.push(`/t/${trip.id}/summary`);
          toast.success(confirm === "close" ? "Trip closed" : "Trip reopened");
        }}
      >
        {confirm === "close"
          ? "Expenses and the route get locked and the final report is produced. Payments can still be recorded."
          : "Everyone can add and edit expenses and the route again."}
      </ConfirmSheet>
      <ConfirmSheet
        open={confirm === "code"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Reset the invite link?"
        confirmLabel="Reset link"
        destructive={false}
        onConfirm={async () => {
          const res = await regenerateJoinCode(trip.id);
          if (!res.ok) {
            toast.error(res.error);
            return false;
          }
          toast.success(`New code: ${res.data.joinCode}`);
        }}
      >
        Anyone with the old link or code won&apos;t be able to join. People already on the trip
        aren&apos;t affected.
      </ConfirmSheet>
      <ConfirmSheet
        open={confirm === "delete"}
        onOpenChange={(o) => {
          if (!o) {
            setConfirm(null);
            setDeleteText("");
          }
        }}
        title={`Delete “${trip.name}”?`}
        confirmLabel="Delete forever"
        onConfirm={async () => {
          if (deleteText.trim().toLowerCase() !== "delete") {
            toast.error("Type DELETE to confirm");
            return false;
          }
          const res = await deleteTrip(trip.id);
          if (!res.ok) {
            toast.error(res.error);
            return false;
          }
          toast.success("Trip deleted");
          router.replace("/trips");
        }}
      >
        <span className="mb-3 block">
          This can&apos;t be undone. Everyone loses access to the route, expenses and balances.
        </span>
        <Label htmlFor="delete-confirm" className="mb-2 block font-bold text-ink">
          Type DELETE to confirm
        </Label>
        <Input
          id="delete-confirm"
          value={deleteText}
          onChange={(e) => setDeleteText(e.target.value)}
          autoComplete="off"
        />
      </ConfirmSheet>
    </div>
  );
}
