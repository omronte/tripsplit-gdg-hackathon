import { MapPinOff } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main
      id="main"
      tabIndex={-1}
      className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-16"
    >
      <EmptyState
        icon={<MapPinOff />}
        title="Off the map"
        action={<Button render={<Link href="/trips" />}>Go to your trips</Button>}
      >
        This page doesn&apos;t exist, or it&apos;s a trip you&apos;re not part of. Ask the group for
        an invite link.
      </EmptyState>
    </main>
  );
}
