"use client";

import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ReloadButton() {
  return (
    <Button size="lg" onClick={() => window.location.reload()}>
      <RotateCcw /> Try again
    </Button>
  );
}
