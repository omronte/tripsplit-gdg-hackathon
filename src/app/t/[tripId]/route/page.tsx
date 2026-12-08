import type { Metadata } from "next";
import { RoutePlanner } from "@/components/trip/route/route-planner";

export const metadata: Metadata = { title: "Route" };

export default function RoutePage() {
  return <RoutePlanner />;
}
