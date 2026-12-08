import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TripProvider } from "@/components/trip/trip-provider";
import { TripShell } from "@/components/trip/trip-shell";
import { getTripAccess } from "@/server/session";
import { loadTripView } from "@/server/trip-data";

export async function generateMetadata({ params }: LayoutProps<"/t/[tripId]">): Promise<Metadata> {
  const { tripId } = await params;
  const { trip } = await getTripAccess(tripId);
  return { title: { default: `${trip.name} · TripKhata`, template: `%s · ${trip.name}` } };
}

export default async function TripLayout({ children, params }: LayoutProps<"/t/[tripId]">) {
  const { tripId } = await params;
  const { user } = await getTripAccess(tripId);
  const view = await loadTripView(tripId, user.id);
  if (!view) notFound();
  return (
    <TripProvider view={view}>
      <TripShell>{children}</TripShell>
    </TripProvider>
  );
}
