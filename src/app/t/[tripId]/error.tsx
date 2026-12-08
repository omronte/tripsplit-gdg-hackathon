"use client";

import { RefreshCw } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";

export default function TripError({ reset }: { error: Error; reset: () => void }) {
  return (
    <EmptyState
      icon={<RefreshCw />}
      title="That didn't load"
      action={
        <Button onClick={reset}>
          <RefreshCw /> Try again
        </Button>
      }
    >
      Something went wrong loading this part of the trip. Your data is safe. Try again in a moment.
    </EmptyState>
  );
}
