"use client";

import {
  Check,
  ExternalLink,
  Lightbulb,
  MapPin,
  NotebookPen,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { ResponsiveSheet } from "@/components/responsive-sheet";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { timeAgo } from "@/lib/format";
import { hasIdeas, mapsUrl, noteLine, PRICE_LABEL, type Idea, type IdeaKind } from "@/lib/ideas";
import { addIdeaToNotes, getStopIdeas } from "@/server/actions/ideas";
import type { ActionResult } from "@/server/actions/util";
import type { PlaceIdeasResult } from "@/server/ideas";
import { cn } from "cn";
import { useTrip } from "../trip-provider";

type Result = ActionResult<PlaceIdeasResult>;

const TABS: { kind: IdeaKind; label: string }[] = [
  { kind: "places", label: "Places to visit" },
  { kind: "food", label: "Local food" },
];

/** AI ideas for one stop: places to visit and local food, with "Add to notes". */
export function IdeasSheet({ stopId, onClose }: { stopId: string | null; onClose: () => void }) {
  const { view, trip, isClosed } = useTrip();
  // Keep the last stop on screen while the sheet animates closed.
  const [shownId, setShownId] = React.useState(stopId);
  if (stopId && stopId !== shownId) setShownId(stopId);
  const stop = view.stops.find((s) => s.id === (stopId ?? shownId));
  const open = Boolean(stopId && stop);

  const [tab, setTab] = React.useState<IdeaKind>("places");
  const [lastOpenId, setLastOpenId] = React.useState(stopId);
  if (stopId !== lastOpenId) {
    setLastOpenId(stopId);
    if (stopId) setTab("places");
  }

  // Results per stop (and per name/location, so a renamed stop gets fresh ideas).
  const [attempt, setAttempt] = React.useState(0);
  const [results, setResults] = React.useState<Record<string, Result>>({});
  const key = stop ? `${stop.id}|${stop.name}|${stop.lat}|${stop.lng}|${attempt}` : null;
  const result = key ? results[key] : undefined;
  const [refreshing, startRefresh] = React.useTransition();

  React.useEffect(() => {
    if (!open || !key || !stop || result) return;
    let live = true;
    getStopIdeas({ tripId: trip.id, stopId: stop.id }).then((res) => {
      if (live) setResults((prev) => ({ ...prev, [key]: res }));
    });
    return () => {
      live = false;
    };
  }, [open, key, stop, result, trip.id]);

  function refresh() {
    if (!stop || !key) return;
    startRefresh(async () => {
      const res = await getStopIdeas({ tripId: trip.id, stopId: stop.id, refresh: true });
      if (!res.ok) return void toast.error(res.error);
      setResults((prev) => ({ ...prev, [key]: res }));
      if (res.data.notice) toast(res.data.notice);
      else toast.success(`Fresh ideas for ${stop.name}`);
    });
  }

  const data = result?.ok ? result.data : null;
  const list = data ? data.ideas[tab] : [];

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={
        <span className="inline-flex items-center gap-2">
          <Sparkles className="size-5 text-tangerine" aria-hidden /> Ideas for{" "}
          {stop?.name ?? "this stop"}
        </span>
      }
      description={
        data?.ideas.intro || "Places to visit and local food worth trying, suggested by AI."
      }
      size="lg"
      footer={
        data && (
          <>
            <p className="min-w-0 flex-1 text-xs font-semibold text-muted-foreground">
              Suggested by AI (Claude) — check details before you go.{" "}
              <time dateTime={data.updatedAt} suppressHydrationWarning>
                Updated {timeAgo(data.updatedAt)}.
              </time>
            </p>
            <Button variant="outline" onClick={refresh} disabled={refreshing}>
              <RefreshCw className={cn(refreshing && "animate-spin")} />{" "}
              {refreshing ? "Refreshing…" : "Refresh"}
            </Button>
          </>
        )
      }
    >
      {!result && <Loading name={stop?.name ?? "this stop"} />}

      {result && !result.ok && (
        <div
          role="alert"
          className="flex flex-col items-start gap-3 rounded-3xl border-2 border-ink bg-paper p-5"
        >
          <p className="font-bold">{result.error}</p>
          <p className="text-sm font-semibold text-muted-foreground">
            Everything else on the trip keeps working — this only affects AI ideas.
          </p>
          {result.code !== "unavailable" && (
            <Button variant="outline" onClick={() => setAttempt((a) => a + 1)}>
              <RefreshCw /> Try again
            </Button>
          )}
        </div>
      )}

      {data && stop && (
        <div className="flex flex-col gap-4">
          {data.stale && data.notice && (
            <p className="rounded-2xl border-2 border-ink bg-pop-yellow/40 px-3 py-2 text-sm font-semibold">
              {data.notice} Showing the ideas from {timeAgo(data.updatedAt)}.
            </p>
          )}
          {!hasIdeas(data.ideas) ? (
            <div className="flex flex-col gap-2 rounded-3xl border-2 border-dashed border-ink/40 p-5">
              <p className="font-bold">No reliable ideas for {stop.name}.</p>
              <p className="text-sm font-semibold text-muted-foreground">
                Rather than make things up, the AI left this one blank — it may be a private or
                little-known place. If it has a better-known name or a nearby town, rename the stop
                and open Ideas again.
              </p>
            </div>
          ) : (
            <>
              <div
                className="flex self-start rounded-full border-2 border-ink bg-paper p-0.5"
                role="tablist"
                aria-label="Kind of idea"
              >
                {TABS.map((t) => (
                  <button
                    key={t.kind}
                    id={`ideas-tab-${t.kind}`}
                    type="button"
                    role="tab"
                    aria-selected={tab === t.kind}
                    aria-controls="ideas-panel"
                    onClick={() => setTab(t.kind)}
                    className={cn(
                      "rounded-full px-3 py-1.5 text-sm font-bold",
                      tab === t.kind ? "bg-ink text-cream" : "text-ink hover:bg-muted",
                    )}
                  >
                    {t.label} <span className="opacity-70">{data.ideas[t.kind].length}</span>
                  </button>
                ))}
              </div>
              <div id="ideas-panel" role="tabpanel" aria-labelledby={`ideas-tab-${tab}`}>
                {list.length === 0 ? (
                  <p className="rounded-3xl border-2 border-dashed border-ink/40 p-5 text-sm font-semibold text-muted-foreground">
                    No {tab === "food" ? "food" : "place"} ideas for {stop.name}. Try Refresh, or
                    check the stop&apos;s name.
                  </p>
                ) : (
                  <ul className="flex flex-col gap-3">
                    {list.map((idea) => (
                      <IdeaCard
                        key={idea.name}
                        idea={idea}
                        kind={tab}
                        stopName={stop.name}
                        inNotes={Boolean(
                          stop.notes?.split("\n").some((l) => l.trim() === noteLine(idea, tab)),
                        )}
                        canAdd={!isClosed}
                        onAdd={() =>
                          addIdeaToNotes({ tripId: trip.id, stopId: stop.id, kind: tab, idea })
                        }
                      />
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </ResponsiveSheet>
  );
}

function Loading({ name }: { name: string }) {
  return (
    <div className="flex flex-col gap-3" aria-busy="true">
      <p className="text-sm font-semibold text-muted-foreground" role="status" aria-live="polite">
        Finding ideas for {name}… the first look can take up to 20 seconds.
      </p>
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="flex flex-col gap-2 rounded-3xl border-2 border-ink/20 bg-paper p-4"
        >
          <Skeleton className="h-5 w-1/2" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-3/4" />
        </div>
      ))}
    </div>
  );
}

function IdeaCard({
  idea,
  kind,
  stopName,
  inNotes,
  canAdd,
  onAdd,
}: {
  idea: Idea;
  kind: IdeaKind;
  stopName: string;
  inNotes: boolean;
  canAdd: boolean;
  onAdd: () => Promise<ActionResult<{ added: boolean; stopName: string }>>;
}) {
  const [pending, startAdd] = React.useTransition();

  function add() {
    startAdd(async () => {
      const res = await onAdd();
      if (!res.ok) return void toast.error(res.error);
      toast.success(
        res.data.added
          ? `Added to ${res.data.stopName}'s notes`
          : `Already in ${res.data.stopName}'s notes`,
      );
    });
  }

  return (
    <li className="flex flex-col gap-2 rounded-3xl border-2 border-ink bg-paper p-4 shadow-pop-xs">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 className="text-base leading-tight font-extrabold">{idea.name}</h3>
        <span className="rounded-full border border-ink/30 px-2 py-0.5 text-xs font-bold text-muted-foreground">
          {PRICE_LABEL[idea.price]}
        </span>
      </div>
      {idea.where && (
        <p className="-mt-1 inline-flex items-center gap-1 text-xs font-bold text-muted-foreground">
          <MapPin className="size-3.5 shrink-0" aria-hidden />
          <span className="sr-only">{kind === "food" ? "Where to try it:" : "Area:"}</span>{" "}
          {idea.where}
        </p>
      )}
      <p className="text-sm font-medium">{idea.why}</p>
      {idea.tip && (
        <p className="flex items-start gap-1.5 text-sm font-medium text-muted-foreground">
          <Lightbulb className="mt-0.5 size-3.5 shrink-0 text-tangerine" aria-hidden />
          <span>
            <span className="sr-only">Tip: </span>
            {idea.tip}
          </span>
        </p>
      )}
      <div className="mt-1 flex flex-wrap gap-2">
        <a
          href={mapsUrl(idea, stopName)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-9 press items-center gap-1.5 rounded-full border-2 border-ink bg-cream px-3 text-sm font-bold"
        >
          <ExternalLink className="size-4" aria-hidden /> Open in Maps
          <span className="sr-only">(opens in a new tab)</span>
        </a>
        {canAdd &&
          (inNotes ? (
            <span className="inline-flex h-9 items-center gap-1.5 px-2 text-sm font-bold text-muted-foreground">
              <Check className="size-4" aria-hidden /> In notes
            </span>
          ) : (
            <button
              type="button"
              onClick={add}
              disabled={pending}
              aria-label={`Add ${idea.name} to ${stopName}'s notes`}
              className="inline-flex h-9 press items-center gap-1.5 rounded-full border-2 border-ink bg-pop-yellow px-3 text-sm font-bold disabled:opacity-60"
            >
              <NotebookPen className="size-4" aria-hidden /> {pending ? "Adding…" : "Add to notes"}
            </button>
          ))}
      </div>
    </li>
  );
}
