/**
 * Trip assistant: turns the trip's current state into a short, ranked list of
 * next steps for the person looking at it ("You owe Riya ₹4,138 — settle up",
 * "Karan leaves after today", "82% of the budget is gone with 2 days left").
 *
 * Deterministic rules over data the app already has: no AI, and it never
 * changes money. Every amount here comes from the ledger (balances and the
 * settle-up plan), so the advice always agrees with the Balances page.
 */
import { addDays, daysBetween, type DateStr, type Transfer } from "@/lib/money";

export interface AssistantMember {
  id: string;
  name: string;
  activeFrom: DateStr;
  /** Last day they are part of the trip; null = staying to the end. */
  activeUntil: DateStr | null;
}

export interface AssistantStop {
  name: string;
  /** How the group gets here from the previous stop (null on the first stop). */
  modeFromPrev: string | null;
  arriveAt: string | null;
}

export interface AssistantInput {
  today: DateStr;
  startDate: DateStr;
  endDate: DateStr;
  closed: boolean;
  budgetMinor: number | null;
  totalSpend: number;
  expenseCount: number;
  me: { id: string; role: "admin" | "member" };
  members: AssistantMember[];
  stops: AssistantStop[];
  /** Net position per member: > 0 the group owes them, < 0 they owe the group. */
  net: Record<string, number>;
  /** The settle-up plan (fewest payments). */
  transfers: Transfer[];
}

export type TipTone = "act" | "warn" | "info" | "good";
export type TipAction = "settle" | "route" | "people" | "expense" | "close" | "report";

export interface Tip {
  /** Stable key for React lists and tests. */
  id: string;
  tone: TipTone;
  title: string;
  body?: string;
  action?: { kind: TipAction; label: string };
  /** Higher shows first. */
  priority: number;
}

/** How many tips the card shows at most. */
export const MAX_TIPS = 4;

/** Formats an amount in minor units for display (injected so this stays pure). */
export type FormatMoney = (minor: number) => string;

export function tripAssistant(input: AssistantInput, money: FormatMoney): Tip[] {
  const tips: Tip[] = [];
  const name = (id: string) => input.members.find((m) => m.id === id)?.name ?? "Someone";
  const member = (id: string) => input.members.find((m) => m.id === id);
  const phase = tripPhase(input);

  // 1. The trip is closed: only settling up is left.
  if (input.closed) {
    if (input.transfers.length === 0) {
      tips.push({
        id: "closed-square",
        tone: "good",
        title: "Everyone is square",
        body: "The trip is closed and every debt is paid.",
        priority: 10,
      });
    } else {
      tips.push({
        id: "closed-settle",
        tone: "act",
        title: `${countLabel(input.transfers.length, "payment")} left to settle the trip`,
        body: "Record each one when it's paid. The final report is ready.",
        action: { kind: "report", label: "Trip report" },
        priority: 60,
      });
    }
  }

  // 2. My own debts and credits, most urgent first: settle with people who are leaving.
  for (const t of input.transfers) {
    const mine = t.fromId === input.me.id;
    const owedToMe = t.toId === input.me.id;
    if (!mine && !owedToMe) continue;
    const other = member(mine ? t.toId : t.fromId);
    const leaving = other ? leavesSoon(other, input.today) : null;
    const amount = money(t.amountMinor);
    if (mine) {
      tips.push({
        id: `pay-${t.toId}`,
        tone: "act",
        title: `Pay ${name(t.toId)} ${amount}`,
        body: leaving
          ? `${name(t.toId)} ${leaving} — settle before then.`
          : "That squares you up with the fewest payments.",
        action: { kind: "settle", label: "Settle up" },
        priority: leaving ? 95 : 80,
      });
    } else {
      tips.push({
        id: `collect-${t.fromId}`,
        tone: leaving ? "warn" : "info",
        title: `${name(t.fromId)} owes you ${amount}`,
        body: leaving ? `${name(t.fromId)} ${leaving} — ask before then.` : undefined,
        action: { kind: "settle", label: "Balances" },
        priority: leaving ? 90 : 50,
      });
    }
  }

  // 3. Someone else leaving soon with money outstanding (for the admin, who runs the trip).
  if (input.me.role === "admin" && !input.closed) {
    for (const m of input.members) {
      if (m.id === input.me.id) continue;
      const leaving = leavesSoon(m, input.today);
      const net = input.net[m.id] ?? 0;
      if (!leaving || net === 0) continue;
      if (
        input.transfers.some(
          (t) =>
            (t.fromId === m.id || t.toId === m.id) &&
            (t.fromId === input.me.id || t.toId === input.me.id),
        )
      )
        continue;
      tips.push({
        id: `leaving-${m.id}`,
        tone: "warn",
        title: `${m.name} ${leaving} and ${net < 0 ? `still owes ${money(-net)}` : `is owed ${money(net)}`}`,
        body: "Settle their share before they go.",
        action: { kind: "settle", label: "Balances" },
        priority: 70,
      });
    }
  }

  // 4. Who should pay for the next shared bill: the person who owes the group most.
  if (!input.closed && phase !== "after" && input.expenseCount > 0) {
    const candidates = input.members.filter(
      (m) => isActive(m, input.today) && (input.net[m.id] ?? 0) < 0,
    );
    candidates.sort((a, b) => (input.net[a.id] ?? 0) - (input.net[b.id] ?? 0));
    const next = candidates[0];
    if (next) {
      const isMe = next.id === input.me.id;
      tips.push({
        id: "next-payer",
        tone: "info",
        title: isMe
          ? "You should pay for the next shared bill"
          : `${next.name} should pay for the next shared bill`,
        body: `${isMe ? "You owe" : `${next.name} owes`} the group the most (${money(-(input.net[next.id] ?? 0))}), so paying next evens things out without a transfer.`,
        action: isMe ? { kind: "expense", label: "Add expense" } : undefined,
        priority: 40,
      });
    }
  }

  // 5. Budget pace while the trip is on.
  if (input.budgetMinor && input.budgetMinor > 0 && !input.closed) {
    const budget = input.budgetMinor;
    const spentPct = Math.round((input.totalSpend / budget) * 100);
    const days = daysBetween(input.startDate, input.endDate) + 1;
    const daysLeft =
      phase === "during"
        ? daysBetween(input.today, input.endDate) + 1
        : phase === "before"
          ? days
          : 0;
    if (input.totalSpend > budget) {
      tips.push({
        id: "budget-over",
        tone: "warn",
        title: `${money(input.totalSpend - budget)} over budget`,
        body: `The group has spent ${money(input.totalSpend)} of ${money(budget)}.`,
        priority: 75,
      });
    } else if (phase === "during") {
      const elapsedPct = Math.round(((days - daysLeft) / days) * 100);
      const perDay = Math.floor((budget - input.totalSpend) / daysLeft);
      const ahead = spentPct - elapsedPct >= 15;
      tips.push({
        id: "budget-pace",
        tone: ahead ? "warn" : "info",
        title: ahead
          ? `${spentPct}% of the budget is gone with ${countLabel(daysLeft, "day")} left`
          : `${money(perDay)} a day left in the budget`,
        body: ahead
          ? `To finish on budget, keep to about ${money(perDay)} a day.`
          : `${spentPct}% used so far, ${countLabel(daysLeft, "day")} to go.`,
        priority: ahead ? 65 : 20,
      });
    }
  }

  // 6. The dates are over but the trip is still open.
  if (!input.closed && phase === "after") {
    tips.push({
      id: "close-trip",
      tone: "act",
      title: "The trip is over — close it",
      body:
        input.me.role === "admin"
          ? "Closing locks the expenses and builds the final report and settlement plan."
          : "Ask the admin to close it to lock expenses and get the final report.",
      action: input.me.role === "admin" ? { kind: "close", label: "Close trip" } : undefined,
      priority: 85,
    });
  }

  // 7. Before the trip: advance bookings belong in the split too.
  if (!input.closed && phase === "before") {
    const inDays = daysBetween(input.today, input.startDate);
    tips.push({
      id: "before-start",
      tone: "info",
      title: `The trip starts in ${countLabel(inDays, "day")}`,
      body: "Add anything booked in advance — hotels, tickets — so it's split fairly from Day 1.",
      action: { kind: "expense", label: "Add booking" },
      priority: 30,
    });
  }

  // 8. Gaps in the route plan.
  if (!input.closed && phase !== "after") {
    const noMode = input.stops.slice(1).filter((s) => !s.modeFromPrev);
    const noTime = input.stops.filter((s) => !s.arriveAt);
    if (noMode.length > 0) {
      tips.push({
        id: "route-mode",
        tone: "info",
        title:
          noMode.length === 1
            ? `How are you getting to ${noMode[0].name}?`
            : `${noMode.length} legs have no way of travelling set`,
        body: "Pick train, bus, car or flight so everyone knows the plan.",
        action: { kind: "route", label: "Plan route" },
        priority: 25,
      });
    } else if (noTime.length > 0 && input.stops.length > 1) {
      tips.push({
        id: "route-time",
        tone: "info",
        title:
          noTime.length === 1
            ? `${noTime[0].name} has no arrival time`
            : `${noTime.length} stops have no arrival time`,
        body: "Times let the group see the day-by-day plan.",
        action: { kind: "route", label: "Plan route" },
        priority: 15,
      });
    }
  }

  // 9. Nobody has joined yet.
  if (!input.closed && input.members.length === 1) {
    tips.push({
      id: "invite",
      tone: "act",
      title: "Invite your group",
      body: "Share the link or the 6-letter code. People can join mid-trip too.",
      action: { kind: "people", label: "Invite" },
      priority: 55,
    });
  }

  // 10. Nothing to do: say so.
  if (tips.length === 0 && input.expenseCount > 0) {
    tips.push({
      id: "all-square",
      tone: "good",
      title: "You're all square",
      body: "Nothing needs your attention right now.",
      priority: 0,
    });
  }

  return tips.sort((a, b) => b.priority - a.priority).slice(0, MAX_TIPS);
}

type Phase = "before" | "during" | "after";

export function tripPhase(input: Pick<AssistantInput, "today" | "startDate" | "endDate">): Phase {
  if (input.today < input.startDate) return "before";
  if (input.today > input.endDate) return "after";
  return "during";
}

/** "leaves after today" / "leaves after tomorrow" when someone's last day is near, else null. */
export function leavesSoon(m: Pick<AssistantMember, "activeUntil">, today: DateStr): string | null {
  if (!m.activeUntil || m.activeUntil < today) return null;
  if (m.activeUntil === today) return "leaves after today";
  if (m.activeUntil === addDays(today, 1)) return "leaves after tomorrow";
  return null;
}

function isActive(m: AssistantMember, today: DateStr) {
  return m.activeFrom <= today && (m.activeUntil === null || m.activeUntil >= today);
}

function countLabel(n: number, word: string) {
  return `${n} ${n === 1 ? word : `${word}s`}`;
}
