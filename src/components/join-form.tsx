"use client";

import { ArrowRight, UserCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { dayLabel, formatDay } from "@/lib/format";
import { eachDay } from "@/lib/money";
import { joinTrip } from "@/server/actions/trips";
import { cn } from "cn";

export function JoinForm({
  code,
  defaultName,
  placeholders,
  trip,
}: {
  code: string;
  defaultName: string;
  placeholders: { id: string; name: string }[];
  trip: { startDate: string; endDate: string; today: string; status: "active" | "closed" };
}) {
  const router = useRouter();
  const sameName = (n: string) =>
    placeholders.find((p) => p.name.trim().toLowerCase() === n.trim().toLowerCase());
  // A guest called "Neha" joining a trip with a placeholder "Neha" is almost certainly her: pre-pick it.
  const [claim, setClaim] = React.useState<string | null>(() => sameName(defaultName)?.id ?? null);
  const [name, setName] = React.useState(defaultName);
  const defaultDay =
    trip.today < trip.startDate
      ? trip.startDate
      : trip.today > trip.endDate
        ? trip.endDate
        : trip.today;
  const [from, setFrom] = React.useState(defaultDay);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();
  const days = eachDay(trip.startDate, trip.endDate);
  const midTrip = trip.today > trip.startDate;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!claim && !name.trim()) return setError("Enter your name");
    startTransition(async () => {
      const res = await joinTrip({
        code,
        claimMemberId: claim,
        displayName: claim ? undefined : name.trim(),
        activeFrom: claim ? undefined : from,
      });
      if (!res.ok) {
        setError(res.error);
        if (res.code === "conflict") router.refresh();
        return;
      }
      router.push(`/t/${res.data.tripId}`);
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      {placeholders.length > 0 && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 font-extrabold">Are you one of these people?</legend>
          <p className="-mt-1 mb-1 text-sm font-semibold text-muted-foreground">
            The admin already added them — pick yours to take over their spot and expenses.
          </p>
          <div className="flex flex-wrap gap-2">
            {placeholders.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={claim === p.id}
                onClick={() => setClaim(claim === p.id ? null : p.id)}
                className={cn(
                  "inline-flex h-10 items-center gap-1.5 rounded-full border-2 border-ink px-3.5 font-bold",
                  claim === p.id ? "bg-cobalt text-white" : "bg-paper hover:bg-cream",
                )}
              >
                {claim === p.id && <UserCheck className="size-4" />} I&apos;m {p.name}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      {!claim && (
        <>
          <div className="flex flex-col gap-2">
            <Label htmlFor="join-name" className="font-bold">
              Your name on this trip
            </Label>
            <Input
              id="join-name"
              value={name}
              maxLength={40}
              onChange={(e) => setName(e.target.value)}
            />
            {sameName(name) && (
              <p className="rounded-xl bg-pop-yellow px-2.5 py-1.5 text-xs font-bold">
                {sameName(name)!.name} is already on this trip. If that&apos;s you, pick
                &ldquo;I&apos;m {sameName(name)!.name}&rdquo; above so you keep their expenses.
              </p>
            )}
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="join-from" className="font-bold">
              When did you join the group?
            </Label>
            <select
              id="join-from"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="h-11 rounded-xl border-2 border-ink bg-paper px-3 text-base font-semibold sm:text-sm"
            >
              {days.map((d) => (
                <option key={d} value={d}>
                  {dayLabel(trip.startDate, d)} · {formatDay(d)}
                  {d === trip.today ? " (today)" : ""}
                </option>
              ))}
            </select>
            <p className="text-xs font-semibold text-muted-foreground">
              {midTrip
                ? "You'll only share expenses from this day on — nothing from before you joined."
                : "You'll share expenses from this day on."}{" "}
              The trip admin can adjust it.
            </p>
          </div>
        </>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-2xl border-2 border-ink bg-pop-pink p-3 text-sm font-bold"
        >
          {error}
        </p>
      )}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Joining…" : claim ? "Claim my spot & join" : "Join trip"} <ArrowRight />
      </Button>
      {trip.status === "closed" && (
        <p className="text-center text-xs font-semibold text-muted-foreground">
          This trip is closed — you can view it and settle up.
        </p>
      )}
    </form>
  );
}
