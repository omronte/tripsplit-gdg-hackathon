import type { Metadata } from "next";
import { BalancesView } from "@/components/trip/balances-view";

export const metadata: Metadata = { title: "Balances" };

export default function BalancesPage() {
  return <BalancesView />;
}
