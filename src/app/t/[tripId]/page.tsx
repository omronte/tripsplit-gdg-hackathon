import { Overview } from "@/components/trip/overview";
import { getTripAccess } from "@/server/session";
import { loadActivity } from "@/server/trip-data";

export default async function TripOverviewPage({ params }: PageProps<"/t/[tripId]">) {
  const { tripId } = await params;
  await getTripAccess(tripId);
  const activity = await loadActivity(tripId, 12);
  return <Overview activity={activity} />;
}
