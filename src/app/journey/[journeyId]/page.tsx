import JourneyWorkspace from "./workspace";

export default async function JourneyPage({ params }: { params: Promise<{ journeyId: string }> }) {
  const { journeyId } = await params;
  return <JourneyWorkspace journeyId={journeyId} />;
}
