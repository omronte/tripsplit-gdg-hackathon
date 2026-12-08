"use client";

import * as React from "react";
import type { Ledger } from "@/lib/money";
import { useTrip } from "./trip-provider";

/** The trip's ledger in the shape the money engine expects (same inputs the server uses). */
export function useLedger(): Ledger {
  const { view } = useTrip();
  return React.useMemo(
    () => ({
      members: view.members.map((m, order) => ({
        id: m.id,
        name: m.displayName,
        activeFrom: m.activeFrom,
        activeUntil: m.activeUntil,
        order,
      })),
      expenses: view.expenses.map((e) => ({
        id: e.id,
        title: e.title,
        amountMinor: e.amountMinor,
        spentOn: e.spentOn,
        paidById: e.paidById,
        category: e.category,
        splitType: e.splitType,
        participantMode: e.participantMode,
        splits: e.splits,
      })),
      settlements: view.settlements.map((s) => ({
        id: s.id,
        fromId: s.fromId,
        toId: s.toId,
        amountMinor: s.amountMinor,
        paidOn: s.paidOn,
      })),
    }),
    [view.members, view.expenses, view.settlements],
  );
}
