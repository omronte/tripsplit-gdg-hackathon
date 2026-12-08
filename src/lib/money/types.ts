import type { Category, ParticipantMode, SplitType } from "../constants";

/** ISO calendar date "YYYY-MM-DD" in the trip's time zone. */
export type DateStr = string;

export interface LedgerMember {
  id: string;
  name: string;
  /** First day this person shares costs (inclusive). */
  activeFrom: DateStr;
  /** Last day this person shares costs (inclusive). null = still on the trip. */
  activeUntil: DateStr | null;
  /** Stable ordering used for deterministic rounding (e.g. join order). */
  order: number;
}

export interface LedgerSplit {
  memberId: string;
  /** exact → minor units, shares → weight, percent → basis points, equal → ignored. */
  value: number | null;
}

export interface LedgerExpense {
  id: string;
  title: string;
  amountMinor: number;
  spentOn: DateStr;
  paidById: string;
  category: Category;
  splitType: SplitType;
  participantMode: ParticipantMode;
  splits: LedgerSplit[];
}

export interface LedgerSettlement {
  id?: string;
  fromId: string;
  toId: string;
  amountMinor: number;
  paidOn: DateStr;
}

export type ExclusionReason = "not_joined_yet" | "already_left";

export interface ShareResult {
  /** memberId → share in minor units. Always sums exactly to the expense amount. */
  shares: Map<string, number>;
  /** People who share this expense, in deterministic order. */
  participants: string[];
  /** People skipped by the automatic late-joiner / early-leaver rule. */
  excluded: { memberId: string; reason: ExclusionReason }[];
  /** True when nobody was on the trip that day and the payer carries the cost. */
  payerFallback: boolean;
}

export interface MemberBalance {
  memberId: string;
  /** Total this person paid for expenses. */
  paid: number;
  /** Total this person consumed (their shares). */
  share: number;
  /** Settlement payments this person sent / received. */
  sent: number;
  received: number;
  /** > 0: the group owes them. < 0: they owe the group. */
  net: number;
}

export interface Transfer {
  fromId: string;
  toId: string;
  amountMinor: number;
}
