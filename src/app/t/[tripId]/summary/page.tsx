import type { Metadata } from "next";
import { SummaryView } from "@/components/trip/summary-view";

export const metadata: Metadata = { title: "Insights" };

export default function SummaryPage() {
  return <SummaryView />;
}
