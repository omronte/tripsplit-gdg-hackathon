"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";
import { dayLabel, formatDay } from "@/lib/format";
import { formatMoney, isActiveOn } from "@/lib/money";
import type { MemberView, TripView } from "@/server/trip-data";

export type LiveStatus = "connecting" | "live" | "offline";
export interface Viewer {
  userId: string;
  name: string;
}

interface ExpenseSheetState {
  open: boolean;
  expenseId: string | null;
  defaults?: { spentOn?: string; stopId?: string; isPlanned?: boolean };
}

interface TripContextValue {
  view: TripView;
  trip: TripView["trip"];
  me: MemberView;
  isAdmin: boolean;
  isClosed: boolean;
  memberById: Map<string, MemberView>;
  money: (minor: number, opts?: { sign?: boolean; compact?: boolean }) => string;
  day: (date: string) => string;
  /** "Day 3 · Mon, 14 Dec" */
  dayFull: (date: string) => string;
  activeOn: (date: string) => MemberView[];
  /** Default date for a new expense: today if within the trip, else the closest trip day. */
  defaultDate: string;
  live: LiveStatus;
  viewers: Viewer[];
  expenseSheet: ExpenseSheetState;
  openExpense: (expenseId?: string | null, defaults?: ExpenseSheetState["defaults"]) => void;
  closeExpense: () => void;
}

const TripContext = React.createContext<TripContextValue | null>(null);

export function useTrip() {
  const ctx = React.useContext(TripContext);
  if (!ctx) throw new Error("useTrip must be used inside <TripProvider>");
  return ctx;
}

function useLiveSync(tripId: string, myUserId: string) {
  const router = useRouter();
  const [live, setLive] = React.useState<LiveStatus>("connecting");
  const [viewers, setViewers] = React.useState<Viewer[]>([]);

  React.useEffect(() => {
    let refreshTimer: ReturnType<typeof setTimeout> | undefined;
    let hadError = false;
    const refresh = () => {
      clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => router.refresh(), 120);
    };

    const source = new EventSource(`/api/trips/${tripId}/events`);
    source.onopen = () => {
      setLive("live");
      // Reconnected after a drop: catch up on anything we missed.
      if (hadError) refresh();
      hadError = false;
    };
    source.onerror = () => {
      hadError = true;
      setLive(source.readyState === EventSource.CLOSED ? "offline" : "connecting");
    };
    const onViewers = (e: MessageEvent) => {
      try {
        const data = JSON.parse(e.data) as { viewers: Viewer[] };
        setViewers(data.viewers ?? []);
      } catch {
        /* ignore */
      }
    };
    source.addEventListener("hello", onViewers);
    source.addEventListener("presence", onViewers);
    source.addEventListener("change", (e: MessageEvent) => {
      try {
        const data = JSON.parse(e.data) as { actorId: string | null; summary?: string };
        if (data.actorId !== myUserId) {
          refresh();
          if (data.summary) toast(data.summary, { id: `live-${data.summary}` });
        }
      } catch {
        refresh();
      }
    });

    // Fallback sync: refresh when the tab regains focus.
    const onFocus = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", onFocus);

    return () => {
      clearTimeout(refreshTimer);
      source.close();
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [tripId, myUserId, router]);

  return { live, viewers };
}

export function TripProvider({ view, children }: { view: TripView; children: React.ReactNode }) {
  const { live, viewers } = useLiveSync(view.trip.id, view.me.userId);
  const [expenseSheet, setExpenseSheet] = React.useState<ExpenseSheetState>({
    open: false,
    expenseId: null,
  });

  const value = React.useMemo<TripContextValue>(() => {
    const memberById = new Map(view.members.map((m) => [m.id, m]));
    const me = memberById.get(view.me.memberId)!;
    const { trip } = view;
    const defaultDate =
      trip.today < trip.startDate
        ? trip.startDate
        : trip.today > trip.endDate
          ? trip.endDate
          : trip.today;
    return {
      view,
      trip,
      me,
      isAdmin: view.me.role === "admin",
      isClosed: trip.status === "closed",
      memberById,
      money: (minor, opts) => formatMoney(minor, trip.currency, opts),
      day: (date) => dayLabel(trip.startDate, date),
      dayFull: (date) => `${dayLabel(trip.startDate, date)} · ${formatDay(date)}`,
      activeOn: (date) => view.members.filter((m) => isActiveOn(m, date)),
      defaultDate,
      live,
      viewers,
      expenseSheet,
      openExpense: (expenseId = null, defaults) =>
        setExpenseSheet({ open: true, expenseId, defaults }),
      closeExpense: () => setExpenseSheet((s) => ({ ...s, open: false })),
    };
  }, [view, live, viewers, expenseSheet]);

  return <TripContext.Provider value={value}>{children}</TripContext.Provider>;
}
