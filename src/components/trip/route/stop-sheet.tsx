"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";
import { ResponsiveSheet } from "@/components/responsive-sheet";
import { Button } from "@/components/ui/button";
import { PlaceInput } from "@/components/place-input";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { TravelMode } from "@/lib/constants";
import { formatDuration, fromZonedInput, toZonedInput } from "@/lib/format";
import { addStop, updateStop } from "@/server/actions/stops";
import type { StopView } from "@/server/trip-data";
import { useTrip } from "../trip-provider";
import { ModePicker } from "./mode-picker";

export type StopSheetTarget =
  { kind: "edit"; stopId: string } | { kind: "add"; afterStopId: string | null } | null;

interface FormState {
  name: string;
  arrive: string;
  depart: string;
  stayHours: string;
  notes: string;
  mode: TravelMode | null;
  /** Set when a suggestion was picked; undefined lets the server look the name up. */
  coords?: { lat: number; lng: number };
}

function fromStop(stop: StopView | undefined, tz: string): FormState {
  return {
    name: stop?.name ?? "",
    arrive: toZonedInput(stop?.arriveAt ?? null, tz),
    depart: toZonedInput(stop?.departAt ?? null, tz),
    stayHours: stop?.stayMinutes != null ? String(+(stop.stayMinutes / 60).toFixed(2)) : "",
    notes: stop?.notes ?? "",
    mode: stop?.modeFromPrev ?? null,
  };
}

export function StopSheet({
  target: openTarget,
  onClose,
}: {
  target: StopSheetTarget;
  onClose: () => void;
}) {
  const { view, trip } = useTrip();
  // Keep showing the last target while the sheet animates closed, so its title doesn't flicker.
  const [lastTarget, setLastTarget] = React.useState(openTarget);
  if (openTarget && openTarget !== lastTarget) setLastTarget(openTarget);
  const target = openTarget ?? lastTarget;
  // Centre of the stops already on the map, to bias place search toward this trip's region.
  const located = view.stops.filter((s) => s.lat != null && s.lng != null);
  const near = located.length
    ? {
        lat: located.reduce((a, s) => a + s.lat!, 0) / located.length,
        lng: located.reduce((a, s) => a + s.lng!, 0) / located.length,
      }
    : null;
  const router = useRouter();
  const stops = view.stops;
  const editing = target?.kind === "edit" ? stops.find((s) => s.id === target.stopId) : undefined;
  const editIndex = editing ? stops.indexOf(editing) : -1;

  // Where a new stop lands: after `afterStopId`, before the stop that follows it.
  const afterIdx =
    target?.kind === "add"
      ? target.afterStopId
        ? stops.findIndex((s) => s.id === target.afterStopId)
        : -1
      : -1;
  const prevStop =
    target?.kind === "add" ? stops[afterIdx] : editIndex > 0 ? stops[editIndex - 1] : undefined;
  const nextStop = target?.kind === "add" ? stops[afterIdx + 1] : undefined;
  const isFirst = target?.kind === "add" ? target.afterStopId === null : editIndex === 0;

  const [form, setForm] = React.useState<FormState>(() => fromStop(editing, trip.timezone));
  const [baseVersion, setBaseVersion] = React.useState<number | null>(editing?.version ?? null);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  const key = openTarget ? JSON.stringify(openTarget) : "closed";
  const [lastKey, setLastKey] = React.useState(key);
  if (key !== lastKey) {
    setLastKey(key);
    if (openTarget) {
      const base = fromStop(editing, trip.timezone);
      if (openTarget.kind === "add") base.mode = nextStop?.modeFromPrev ?? null;
      setForm(base);
      setBaseVersion(editing?.version ?? null);
      setError(null);
    }
  }

  const stale = editing && baseVersion !== null && editing.version !== baseVersion;
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  const arriveIso = fromZonedInput(form.arrive, trip.timezone);
  const departIso = fromZonedInput(form.depart, trip.timezone);
  const computedStay =
    arriveIso && departIso
      ? Math.round((new Date(departIso).getTime() - new Date(arriveIso).getTime()) / 60000)
      : null;

  function submit() {
    setError(null);
    if (!form.name.trim()) return setError("Name this stop");
    if (computedStay !== null && computedStay < 0)
      return setError("Departure can't be before arrival");
    const stayMinutes =
      computedStay ?? (form.stayHours ? Math.round(Number(form.stayHours) * 60) : null);
    if (stayMinutes !== null && !Number.isFinite(stayMinutes))
      return setError("Stay should be a number of hours");
    const fields = {
      tripId: trip.id,
      name: form.name.trim(),
      arriveAt: arriveIso,
      departAt: departIso,
      stayMinutes,
      notes: form.notes,
      modeFromPrev: isFirst ? null : form.mode,
      ...(form.coords ? { lat: form.coords.lat, lng: form.coords.lng } : {}),
    };
    startTransition(async () => {
      const res =
        target?.kind === "edit" && editing
          ? await updateStop({
              ...fields,
              stopId: editing.id,
              version: baseVersion ?? editing.version,
              legMinutes: editing.legMinutes,
              legNotes: editing.legNotes,
            })
          : await addStop({
              ...fields,
              afterStopId: target?.kind === "add" ? target.afterStopId : null,
            });
      if (!res.ok) {
        setError(res.error);
        if (res.code === "conflict") router.refresh();
        return;
      }
      toast.success(
        target?.kind === "edit" ? `Saved ${fields.name}` : `Added ${fields.name} to the route`,
      );
      onClose();
    });
  }

  const title =
    target?.kind === "edit"
      ? `Edit ${editing?.name ?? "stop"}`
      : prevStop && nextStop
        ? `Add a stop between ${prevStop.name} and ${nextStop.name}`
        : prevStop
          ? `Add a stop after ${prevStop.name}`
          : "Add a starting point";

  return (
    <ResponsiveSheet
      open={Boolean(openTarget)}
      onOpenChange={(o) => !o && onClose()}
      title={title}
      footer={
        <>
          {error && (
            <p role="alert" className="min-w-0 flex-1 text-sm font-bold text-destructive">
              {error}
            </p>
          )}
          <Button size="lg" className="ml-auto min-w-32" onClick={submit} disabled={pending}>
            {pending ? "Saving…" : target?.kind === "edit" ? "Save stop" : "Add stop"}
          </Button>
        </>
      }
    >
      <fieldset disabled={pending} className="flex flex-col gap-5">
        {stale && (
          <div className="flex items-start gap-3 rounded-2xl border-2 border-ink bg-pop-yellow p-3 text-sm font-semibold">
            <AlertTriangle className="mt-0.5 size-5 shrink-0" />
            <span className="flex-1">Someone else just edited this stop.</span>
            <Button
              size="sm"
              variant="outline"
              type="button"
              onClick={() => {
                setForm(fromStop(editing, trip.timezone));
                setBaseVersion(editing!.version);
              }}
            >
              <RotateCcw /> Load latest
            </Button>
          </div>
        )}
        <div className="flex flex-col gap-2">
          <Label htmlFor="stop-name" className="font-bold">
            Place
          </Label>
          <PlaceInput
            id="stop-name"
            near={near}
            autoFocus={target?.kind === "add"}
            placeholder="Search a city or place — e.g. Ajmer"
            value={form.name}
            onChange={(name) => setForm((f) => ({ ...f, name, coords: undefined }))}
            onPick={(hit) =>
              setForm((f) => ({ ...f, name: hit.name, coords: { lat: hit.lat, lng: hit.lng } }))
            }
          />
        </div>

        {!isFirst && (
          <ModePicker
            value={form.mode}
            onChange={(m) => set("mode", m)}
            label={prevStop ? `How do you get here from ${prevStop.name}?` : "How do you get here?"}
          />
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="arrive" className="font-bold">
              Arrive
            </Label>
            <Input
              id="arrive"
              type="datetime-local"
              value={form.arrive}
              onChange={(e) => set("arrive", e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="depart" className="font-bold">
              Leave
            </Label>
            <Input
              id="depart"
              type="datetime-local"
              value={form.depart}
              onChange={(e) => set("depart", e.target.value)}
            />
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="stay" className="font-bold">
            Stay
          </Label>
          {computedStay !== null && computedStay >= 0 ? (
            <p className="rounded-xl border-2 border-dashed border-ink/40 px-3 py-2.5 text-sm font-semibold">
              {formatDuration(computedStay) || "0m"}{" "}
              <span className="text-muted-foreground">— from arrival and departure</span>
            </p>
          ) : (
            <div className="relative">
              <Input
                id="stay"
                inputMode="decimal"
                placeholder="e.g. 4"
                value={form.stayHours}
                onChange={(e) => set("stayHours", e.target.value.replace(/[^\d.]/g, ""))}
                className="pr-16"
              />
              <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm font-bold text-muted-foreground">
                hours
              </span>
            </div>
          )}
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="stop-notes" className="font-bold">
            Notes
          </Label>
          <Textarea
            id="stop-notes"
            placeholder="Hotel name, things to see, who's booking what…"
            value={form.notes}
            maxLength={1000}
            onChange={(e) => set("notes", e.target.value)}
          />
        </div>
      </fieldset>
    </ResponsiveSheet>
  );
}
