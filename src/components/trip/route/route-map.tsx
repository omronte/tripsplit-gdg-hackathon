"use client";

import { MapPinned } from "lucide-react";
import dynamic from "next/dynamic";
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { locateStops } from "@/server/actions/stops";
import type { StopView } from "@/server/trip-data";
import { useTrip } from "../trip-provider";

const Inner = dynamic(() => import("./route-map-inner"), {
  ssr: false,
  loading: () => <Skeleton className="size-full rounded-none" />,
});

export function RouteMap({ stops, className }: { stops: StopView[]; className?: string }) {
  const { trip, isClosed } = useTrip();
  const missing = stops.filter((s) => s.lat == null || s.lng == null);
  const [pending, startTransition] = React.useTransition();

  return (
    <section className={className} aria-label="Route map">
      <div className="relative isolate h-72 overflow-hidden rounded-3xl border-2 border-ink shadow-pop-sm sm:h-96 lg:h-[30rem]">
        <Inner stops={stops} />
      </div>
      {missing.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold text-muted-foreground">
          <span className="flex-1">
            {missing.map((s) => s.name).join(", ")} {missing.length === 1 ? "isn't" : "aren't"} on
            the map yet.
          </span>
          {!isClosed && (
            <Button
              size="sm"
              variant="outline"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const res = await locateStops({ tripId: trip.id });
                  if (!res.ok) toast.error(res.error);
                  else if (res.data.found === 0)
                    toast.error(
                      "Couldn't find those places. Try a more specific name, like “Ajmer, Rajasthan”.",
                    );
                })
              }
            >
              <MapPinned /> {pending ? "Finding…" : "Find on map"}
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
