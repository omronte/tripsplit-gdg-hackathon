"use client";

import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { restrictToVerticalAxis } from "@dnd-kit/modifiers";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  ArrowDown,
  ArrowUp,
  CalendarClock,
  Clock,
  GripVertical,
  MoreVertical,
  Pencil,
  Plus,
  Sparkles,
  StickyNote,
  Trash2,
} from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { ConfirmSheet } from "@/components/confirm-sheet";
import { ModeIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { TRAVEL_MODE_LABEL } from "@/lib/constants";
import { dayLabel, formatDuration, formatInstant, pluralise } from "@/lib/format";
import { estimateLeg } from "@/lib/geo";
import { deleteStop, moveStop } from "@/server/actions/stops";
import type { StopView } from "@/server/trip-data";
import { cn } from "cn";
import { PageHeader } from "../bits";
import { useTrip } from "../trip-provider";
import { IdeasSheet } from "./ideas-sheet";
import { LegSheet } from "./leg-sheet";
import { RouteMap } from "./route-map";
import { StopSheet, type StopSheetTarget } from "./stop-sheet";

function stayText(s: StopView) {
  if (s.arriveAt && s.departAt) {
    return formatDuration(Math.round((Date.parse(s.departAt) - Date.parse(s.arriveAt)) / 60000));
  }
  return s.stayMinutes != null ? formatDuration(s.stayMinutes) : null;
}

function InsertButton({
  label,
  onClick,
  disabled,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="flex size-8 press items-center justify-center rounded-full border-2 border-ink bg-tangerine shadow-pop-xs disabled:hidden"
    >
      <Plus className="size-4" strokeWidth={3} />
    </button>
  );
}

function Leg({
  from,
  to,
  onEdit,
  onInsert,
  disabled,
}: {
  from: StopView;
  to: StopView;
  onEdit: () => void;
  onInsert: () => void;
  disabled: boolean;
}) {
  const estimate = estimateLeg(from, to, to.modeFromPrev);
  const minutes = to.legMinutes ?? estimate?.minutes ?? null;
  return (
    <li
      className="relative flex items-center gap-3 py-1.5 pl-[19px]"
      aria-label={`Journey from ${from.name} to ${to.name}`}
    >
      <span
        aria-hidden
        className="absolute top-0 bottom-0 left-[26px] border-l-[3px] border-dashed border-ink/35"
      />
      <button
        type="button"
        onClick={onEdit}
        disabled={disabled}
        className={cn(
          "relative z-10 ml-8 flex min-h-11 flex-1 items-center gap-2.5 rounded-2xl border-2 border-dashed px-3 py-1.5 text-left transition-colors",
          to.modeFromPrev
            ? "border-ink/40 bg-paper/70 hover:bg-paper"
            : "border-tangerine bg-tangerine/10 hover:bg-tangerine/20",
        )}
      >
        <span
          className={cn(
            "flex size-8 shrink-0 items-center justify-center rounded-xl border-2 border-ink",
            to.modeFromPrev ? "bg-cobalt text-white" : "bg-paper",
          )}
        >
          <ModeIcon mode={to.modeFromPrev} className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-extrabold">
            {to.modeFromPrev ? TRAVEL_MODE_LABEL[to.modeFromPrev] : "Choose how you travel"}
          </span>
          {(minutes != null || estimate) && (
            <span className="block text-xs font-semibold text-muted-foreground">
              {minutes != null &&
                (to.legMinutes != null ? formatDuration(minutes) : `≈ ${formatDuration(minutes)}`)}
              {estimate && ` · ${estimate.km.toLocaleString("en-IN")} km`}
              {to.legMinutes == null && estimate && " (estimate)"}
            </span>
          )}
        </span>
        {!disabled && <Pencil className="size-4 shrink-0 opacity-50" />}
      </button>
      <InsertButton
        label={`Add a stop between ${from.name} and ${to.name}`}
        onClick={onInsert}
        disabled={disabled}
      />
    </li>
  );
}

function StopCard({
  stop,
  index,
  count,
  onEdit,
  onIdeas,
  onDelete,
  onMove,
  disabled,
}: {
  stop: StopView;
  index: number;
  count: number;
  onEdit: () => void;
  onIdeas: () => void;
  onDelete: () => void;
  onMove: (dir: -1 | 1) => void;
  disabled: boolean;
}) {
  const { trip } = useTrip();
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: stop.id,
    disabled,
  });
  const isEnd = index === 0 || index === count - 1;
  const stay = stayText(stop);
  const arriveDay = stop.arriveAt ? dayLabel(trip.startDate, stop.arriveAt.slice(0, 10)) : null;

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn("relative", isDragging && "z-20")}
    >
      <div
        className={cn(
          "flex items-start gap-3 rounded-3xl border-2 border-ink bg-paper p-3 shadow-pop-sm transition-shadow sm:p-4",
          isDragging && "rotate-1 shadow-pop-lg",
        )}
      >
        <span
          className={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-full border-2 border-ink text-sm font-extrabold",
            index === 0 ? "bg-pop-mint" : index === count - 1 ? "bg-tangerine" : "bg-pop-yellow",
          )}
          aria-hidden
        >
          {index + 1}
        </span>
        <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
          <button
            type="button"
            onClick={onEdit}
            className="w-full min-w-0 text-left"
            disabled={disabled}
          >
            <span className="flex flex-wrap items-center gap-x-2">
              <span className="text-lg leading-tight font-extrabold">{stop.name}</span>
              {isEnd && (
                <span className="text-[10px] font-extrabold tracking-wider text-muted-foreground uppercase">
                  {index === 0 ? "start" : "end"}
                </span>
              )}
            </span>
            <span className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs font-semibold text-muted-foreground">
              {stop.arriveAt && (
                <span className="inline-flex items-center gap-1">
                  <CalendarClock className="size-3.5" />
                  {index === 0 ? "Leave" : "Arrive"} {formatInstant(stop.arriveAt, trip.timezone)}
                </span>
              )}
              {!stop.arriveAt && stop.departAt && (
                <span className="inline-flex items-center gap-1">
                  <CalendarClock className="size-3.5" />
                  Leave {formatInstant(stop.departAt, trip.timezone)}
                </span>
              )}
              {stay && (
                <span className="inline-flex items-center gap-1">
                  <Clock className="size-3.5" />
                  Stay {stay}
                </span>
              )}
              {!stop.arriveAt && !stop.departAt && !stay && !disabled && (
                <span>
                  {stop.notes ? "Tap to add times and stay" : "Tap to add times, stay and notes"}
                </span>
              )}
            </span>
            {stop.notes && (
              <span className="mt-1.5 flex items-start gap-1 text-sm font-medium">
                <StickyNote className="mt-0.5 size-3.5 shrink-0 opacity-60" />
                <span className="line-clamp-2">{stop.notes}</span>
              </span>
            )}
            {arriveDay && <span className="sr-only">{arriveDay}</span>}
          </button>
          <button
            type="button"
            onClick={onIdeas}
            aria-label={`Ideas · places & food for ${stop.name}`}
            className="inline-flex press items-center gap-1.5 rounded-full border-2 border-ink bg-cream px-2.5 py-1 text-xs font-bold"
          >
            <Sparkles className="size-3.5 text-tangerine" aria-hidden /> Ideas · places &amp; food
          </button>
        </div>
        {!disabled && (
          <div className="flex shrink-0 items-center">
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <button
                    type="button"
                    aria-label={`Options for ${stop.name}`}
                    className="flex size-10 items-center justify-center rounded-full hover:bg-muted"
                  />
                }
              >
                <MoreVertical className="size-5" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem onClick={onEdit}>
                  <Pencil /> Edit stop
                </DropdownMenuItem>
                <DropdownMenuItem onClick={onIdeas}>
                  <Sparkles /> Ideas for this stop
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => onMove(-1)} disabled={index === 0}>
                  <ArrowUp /> Move up
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => onMove(1)} disabled={index === count - 1}>
                  <ArrowDown /> Move down
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onClick={onDelete} disabled={count <= 2}>
                  <Trash2 /> Remove
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <button
              type="button"
              ref={setActivatorNodeRef}
              {...attributes}
              {...listeners}
              aria-label={`Drag to reorder ${stop.name}`}
              aria-roledescription="sortable stop"
              className="flex size-10 cursor-grab touch-none items-center justify-center rounded-full hover:bg-muted active:cursor-grabbing"
            >
              <GripVertical className="size-5" />
            </button>
          </div>
        )}
      </div>
    </li>
  );
}

export function RoutePlanner() {
  const { view, trip, isClosed } = useTrip();
  const [order, setOrder] = React.useState(() => view.stops.map((s) => s.id));
  const [serverStops, setServerStops] = React.useState(view.stops);
  const [pendingMove, startMove] = React.useTransition();
  const [stopTarget, setStopTarget] = React.useState<StopSheetTarget>(null);
  const [legStopId, setLegStopId] = React.useState<string | null>(null);
  const [ideasStopId, setIdeasStopId] = React.useState<string | null>(null);
  const [deleting, setDeleting] = React.useState<StopView | null>(null);

  // Server data wins whenever it changes (someone else edited, or our save landed).
  if (serverStops !== view.stops) {
    setServerStops(view.stops);
    setOrder(view.stops.map((s) => s.id));
  }

  const byId = new Map(view.stops.map((s) => [s.id, s]));
  const stops = order.map((id) => byId.get(id)).filter((s): s is StopView => Boolean(s));
  const disabled = isClosed;

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function commitMove(stopId: string, nextOrder: string[]) {
    const previous = order;
    setOrder(nextOrder);
    const idx = nextOrder.indexOf(stopId);
    const afterStopId = idx === 0 ? null : nextOrder[idx - 1];
    startMove(async () => {
      const res = await moveStop({ tripId: trip.id, stopId, afterStopId });
      if (!res.ok) {
        setOrder(previous);
        toast.error(res.error);
      }
    });
  }

  function onDragEnd(e: DragEndEvent) {
    if (!e.over || e.active.id === e.over.id) return;
    const from = order.indexOf(String(e.active.id));
    const to = order.indexOf(String(e.over.id));
    commitMove(String(e.active.id), arrayMove(order, from, to));
  }

  function move(stopId: string, dir: -1 | 1) {
    const from = order.indexOf(stopId);
    const to = from + dir;
    if (to < 0 || to >= order.length) return;
    commitMove(stopId, arrayMove(order, from, to));
  }

  const totalKm = stops.reduce((sum, s, i) => {
    if (i === 0) return sum;
    return sum + (estimateLeg(stops[i - 1], s, s.modeFromPrev)?.km ?? 0);
  }, 0);

  return (
    <div>
      <PageHeader
        title="Route"
        subtitle={
          <>
            {stops[0]?.name} → {stops[stops.length - 1]?.name} · {pluralise(stops.length, "stop")}
            {totalKm > 0 && ` · ≈ ${totalKm.toLocaleString("en-IN")} km`}
          </>
        }
        actions={
          !disabled && (
            <Button
              variant="cobalt"
              onClick={() =>
                setStopTarget({
                  kind: "add",
                  afterStopId: stops[stops.length - 2]?.id ?? stops[0]?.id ?? null,
                })
              }
            >
              <Plus /> Add stop
            </Button>
          )
        }
      />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <DndContext
            id="route-stops"
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={onDragEnd}
            modifiers={[restrictToVerticalAxis]}
          >
            <SortableContext items={order} strategy={verticalListSortingStrategy}>
              <ol
                className={cn("flex flex-col", pendingMove && "opacity-80")}
                aria-label="Stops in order"
              >
                {!disabled && (
                  <li className="flex justify-start pb-2 pl-[11px]">
                    <button
                      type="button"
                      onClick={() => setStopTarget({ kind: "add", afterStopId: null })}
                      className="inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-bold text-muted-foreground hover:bg-muted"
                    >
                      <Plus className="size-3.5" /> Add a stop before {stops[0]?.name}
                    </button>
                  </li>
                )}
                {stops.map((s, i) => (
                  <React.Fragment key={s.id}>
                    {i > 0 && (
                      <Leg
                        from={stops[i - 1]}
                        to={s}
                        disabled={disabled}
                        onEdit={() => setLegStopId(s.id)}
                        onInsert={() =>
                          setStopTarget({ kind: "add", afterStopId: stops[i - 1].id })
                        }
                      />
                    )}
                    <StopCard
                      stop={s}
                      index={i}
                      count={stops.length}
                      disabled={disabled}
                      onEdit={() => setStopTarget({ kind: "edit", stopId: s.id })}
                      onIdeas={() => setIdeasStopId(s.id)}
                      onDelete={() => setDeleting(s)}
                      onMove={(dir) => move(s.id, dir)}
                    />
                  </React.Fragment>
                ))}
                {!disabled && (
                  <li className="flex justify-start pt-2 pl-[11px]">
                    <button
                      type="button"
                      onClick={() =>
                        setStopTarget({
                          kind: "add",
                          afterStopId: stops[stops.length - 1]?.id ?? null,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-bold text-muted-foreground hover:bg-muted"
                    >
                      <Plus className="size-3.5" /> Add a stop after {stops[stops.length - 1]?.name}
                    </button>
                  </li>
                )}
              </ol>
            </SortableContext>
          </DndContext>
          {!disabled && (
            <p className="mt-4 text-xs font-semibold text-muted-foreground">
              Drag the handle (or use the ⋮ menu) to reorder. Tap a journey to change how you
              travel. Everyone on the trip sees changes instantly.
            </p>
          )}
        </div>
        <div className="lg:col-span-5">
          <div className="lg:sticky lg:top-8">
            <RouteMap stops={stops} />
          </div>
        </div>
      </div>

      <StopSheet target={stopTarget} onClose={() => setStopTarget(null)} />
      <LegSheet stopId={legStopId} onClose={() => setLegStopId(null)} />
      <IdeasSheet stopId={ideasStopId} onClose={() => setIdeasStopId(null)} />
      <ConfirmSheet
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Remove ${deleting?.name ?? "this stop"}?`}
        confirmLabel="Remove stop"
        onConfirm={async () => {
          if (!deleting) return;
          const res = await deleteStop({ tripId: trip.id, stopId: deleting.id });
          if (!res.ok) {
            toast.error(res.error);
            return false;
          }
          toast.success(`Removed ${deleting.name}`);
        }}
      >
        The journeys on either side join up. Expenses linked to this stop are kept.
      </ConfirmSheet>
    </div>
  );
}
