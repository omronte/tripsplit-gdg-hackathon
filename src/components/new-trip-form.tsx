"use client";

import { ArrowDown, ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";
import { PlaceInput } from "@/components/place-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CURRENCIES } from "@/lib/constants";
import { addDays } from "@/lib/money";
import { createTrip } from "@/server/actions/trips";

function localToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function NewTripForm({ defaultName }: { defaultName: string }) {
  const router = useRouter();
  const [form, setForm] = React.useState(() => {
    const today = localToday();
    return {
      name: "",
      origin: "",
      destination: "",
      startDate: today,
      endDate: addDays(today, 4),
      currency: "INR",
      yourName: defaultName,
    };
  });
  type Point = { lat: number; lng: number };
  const [points, setPoints] = React.useState<{ origin: Point | null; destination: Point | null }>({
    origin: null,
    destination: null,
  });
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();
  const set = (k: keyof typeof form, v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: "" }));
  };

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!form.name.trim()) next.name = "Give your trip a name";
    if (!form.origin.trim()) next.origin = "Where does it start?";
    if (!form.destination.trim()) next.destination = "Where does it end?";
    if (!form.startDate) next.startDate = "Pick a start date";
    if (!form.endDate) next.endDate = "Pick an end date";
    else if (form.endDate < form.startDate) next.endDate = "End date can't be before the start";
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;
    setFormError(null);
    startTransition(async () => {
      const res = await createTrip({
        ...form,
        originPoint: points.origin,
        destinationPoint: points.destination,
      });
      if (!res.ok) return setFormError(res.error);
      router.push(`/t/${res.data.tripId}`);
    });
  }

  const err = (k: string) =>
    errors[k] ? (
      <p id={`${k}-error`} className="text-sm font-bold text-destructive">
        {errors[k]}
      </p>
    ) : null;

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <fieldset disabled={pending} className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <Label htmlFor="name" className="font-bold">
            Trip name
          </Label>
          <Input
            id="name"
            autoFocus
            placeholder="Rajasthan Trip"
            maxLength={60}
            value={form.name}
            onChange={(e) => set("name", e.target.value)}
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? "name-error" : undefined}
          />
          {err("name")}
        </div>
        <div className="grid gap-3 rounded-2xl border-2 border-ink bg-cream p-3.5 sm:grid-cols-[1fr_auto_1fr] sm:items-start">
          <div className="flex flex-col gap-2">
            <Label htmlFor="origin" className="font-bold">
              Starting from
            </Label>
            <PlaceInput
              id="origin"
              placeholder="Delhi"
              value={form.origin}
              onChange={(v) => {
                set("origin", v);
                setPoints((p) => ({ ...p, origin: null }));
              }}
              onPick={(h) => {
                set("origin", h.name);
                setPoints((p) => ({ ...p, origin: { lat: h.lat, lng: h.lng } }));
              }}
              aria-invalid={Boolean(errors.origin)}
            />
            {err("origin")}
          </div>
          <span className="flex justify-center pt-1 sm:pt-9" aria-hidden>
            <ArrowDown className="size-5 sm:hidden" />
            <ArrowRight className="hidden size-5 sm:block" />
          </span>
          <div className="flex flex-col gap-2">
            <Label htmlFor="destination" className="font-bold">
              Ending at
            </Label>
            <PlaceInput
              id="destination"
              placeholder="Udaipur"
              value={form.destination}
              near={points.origin}
              onChange={(v) => {
                set("destination", v);
                setPoints((p) => ({ ...p, destination: null }));
              }}
              onPick={(h) => {
                set("destination", h.name);
                setPoints((p) => ({ ...p, destination: { lat: h.lat, lng: h.lng } }));
              }}
              aria-invalid={Boolean(errors.destination)}
            />
            {err("destination")}
          </div>
          <p className="text-xs font-semibold text-muted-foreground sm:col-span-3">
            You can add stops in between (and reorder them) right after this.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-2">
            <Label htmlFor="startDate" className="font-bold">
              First day
            </Label>
            <Input
              id="startDate"
              type="date"
              value={form.startDate}
              onChange={(e) => set("startDate", e.target.value)}
              aria-invalid={Boolean(errors.startDate)}
            />
            {err("startDate")}
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="endDate" className="font-bold">
              Last day
            </Label>
            <Input
              id="endDate"
              type="date"
              min={form.startDate}
              value={form.endDate}
              onChange={(e) => set("endDate", e.target.value)}
              aria-invalid={Boolean(errors.endDate)}
              aria-describedby={errors.endDate ? "endDate-error" : undefined}
            />
            {err("endDate")}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-2">
            <Label htmlFor="currency" className="font-bold">
              Currency
            </Label>
            <select
              id="currency"
              value={form.currency}
              onChange={(e) => set("currency", e.target.value)}
              className="h-11 rounded-xl border-2 border-ink bg-paper px-3 text-base font-semibold sm:text-sm"
            >
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="yourName" className="font-bold">
              Your name
            </Label>
            <Input
              id="yourName"
              aria-describedby="yourName-hint"
              value={form.yourName}
              maxLength={40}
              onChange={(e) => set("yourName", e.target.value)}
            />
          </div>
          <p id="yourName-hint" className="col-span-2 text-xs font-medium text-muted-foreground">
            Amounts are kept in the trip currency; your name is how the group sees you on this trip.
          </p>
        </div>
      </fieldset>
      {formError && (
        <p
          role="alert"
          className="rounded-2xl border-2 border-ink bg-pop-pink p-3 text-sm font-bold"
        >
          {formError}
        </p>
      )}
      <Button type="submit" size="lg" disabled={pending} className="self-stretch sm:self-end">
        {pending ? "Creating…" : "Create trip"} <ArrowRight />
      </Button>
    </form>
  );
}
