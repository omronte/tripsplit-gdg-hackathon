"use client";

import * as React from "react";
import { toast } from "sonner";
import { ResponsiveSheet } from "@/components/responsive-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TRAVEL_MODE_SHORT, type TravelMode } from "@/lib/constants";
import { estimateLeg } from "@/lib/geo";
import { setLegMode } from "@/server/actions/stops";
import { useTrip } from "../trip-provider";
import { ModePicker } from "./mode-picker";

/** Edit the journey that arrives at `stopId`: travel mode and duration. */
export function LegSheet({ stopId, onClose }: { stopId: string | null; onClose: () => void }) {
  const { view, trip } = useTrip();
  // Keep the last journey on screen while the sheet animates closed.
  const [shownId, setShownId] = React.useState(stopId);
  if (stopId && stopId !== shownId) setShownId(stopId);
  const activeId = stopId ?? shownId;
  const idx = activeId ? view.stops.findIndex((s) => s.id === activeId) : -1;
  const to = idx > 0 ? view.stops[idx] : undefined;
  const from = idx > 0 ? view.stops[idx - 1] : undefined;

  const [mode, setMode] = React.useState<TravelMode | null>(to?.modeFromPrev ?? null);
  const [hours, setHours] = React.useState("");
  const [mins, setMins] = React.useState("");
  const [pending, startTransition] = React.useTransition();
  const [error, setError] = React.useState<string | null>(null);

  const [lastId, setLastId] = React.useState(stopId);
  if (stopId !== lastId) {
    setLastId(stopId);
    if (to) {
      setMode(to.modeFromPrev);
      setHours(to.legMinutes != null ? String(Math.floor(to.legMinutes / 60)) : "");
      setMins(to.legMinutes != null ? String(to.legMinutes % 60) : "");
      setError(null);
    }
  }

  const estimate = from && to ? estimateLeg(from, to, mode) : null;
  const pickMode = (m: TravelMode) => {
    if (m !== mode) {
      // A different mode takes a different time: fall back to the estimate unless they type one.
      setHours("");
      setMins("");
    }
    setMode(m);
  };

  function save(nextMode = mode) {
    if (!to) return;
    const total = hours || mins ? Number(hours || 0) * 60 + Number(mins || 0) : null;
    startTransition(async () => {
      const res = await setLegMode({
        tripId: trip.id,
        stopId: to.id,
        mode: nextMode,
        legMinutes: total,
      });
      if (!res.ok) return setError(res.error);
      toast.success(
        `${from?.name} → ${to.name}: ${nextMode ? TRAVEL_MODE_SHORT[nextMode] : "no mode"}`,
      );
      onClose();
    });
  }

  return (
    <ResponsiveSheet
      open={Boolean(stopId && to)}
      onOpenChange={(o) => !o && onClose()}
      title={from && to ? `${from.name} → ${to.name}` : "Journey"}
      description="Pick how the group travels this leg."
      size="sm"
      footer={
        <>
          {error && (
            <p role="alert" className="flex-1 text-sm font-bold text-destructive">
              {error}
            </p>
          )}
          <Button size="lg" className="ml-auto" onClick={() => save()} disabled={pending}>
            {pending ? "Saving…" : "Save journey"}
          </Button>
        </>
      }
    >
      <fieldset disabled={pending} className="flex flex-col gap-5">
        <ModePicker value={mode} onChange={pickMode} label="Travel mode" />
        <div className="flex flex-col gap-2">
          <span className="text-sm font-bold">Travel time (optional)</span>
          {estimate && (
            <span className="-mt-1 text-xs font-semibold text-muted-foreground">
              About {estimate.km.toLocaleString("en-IN")} km
              {estimate.minutes != null &&
                ` — leave blank to use the estimate (≈ ${Math.floor(estimate.minutes / 60)}h ${estimate.minutes % 60}m)`}
              .
            </span>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="relative">
              <Label htmlFor="leg-h" className="sr-only">
                Hours
              </Label>
              <Input
                id="leg-h"
                inputMode="numeric"
                placeholder={
                  estimate?.minutes != null ? String(Math.floor(estimate.minutes / 60)) : "4"
                }
                value={hours}
                onChange={(e) => setHours(e.target.value.replace(/\D/g, ""))}
                className="pr-10"
              />
              <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm font-bold text-muted-foreground">
                h
              </span>
            </div>
            <div className="relative">
              <Label htmlFor="leg-m" className="sr-only">
                Minutes
              </Label>
              <Input
                id="leg-m"
                inputMode="numeric"
                placeholder={estimate?.minutes != null ? String(estimate.minutes % 60) : "30"}
                value={mins}
                onChange={(e) => setMins(e.target.value.replace(/\D/g, "").slice(0, 2))}
                className="pr-10"
              />
              <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm font-bold text-muted-foreground">
                m
              </span>
            </div>
          </div>
        </div>
      </fieldset>
    </ResponsiveSheet>
  );
}
