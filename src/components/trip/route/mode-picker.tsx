"use client";

import { ModeIcon } from "@/components/icons";
import { TRAVEL_MODE_LABEL, TRAVEL_MODES, type TravelMode } from "@/lib/constants";
import { cn } from "cn";

export function ModePicker({
  value,
  onChange,
  label = "How do you travel?",
}: {
  value: TravelMode | null;
  onChange: (mode: TravelMode) => void;
  label?: string;
}) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-bold" id="mode-picker-label">
        {label}
      </span>
      <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-labelledby="mode-picker-label">
        {TRAVEL_MODES.map((m) => {
          const on = value === m;
          return (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(m)}
              className={cn(
                "flex flex-col items-center gap-1 rounded-2xl border-2 border-ink px-1 py-2.5 text-[11px] leading-tight font-bold transition-transform",
                on
                  ? "-translate-y-0.5 bg-cobalt text-white shadow-pop-sm"
                  : "bg-paper hover:bg-cream",
              )}
            >
              <ModeIcon mode={m} className="size-5" />
              {TRAVEL_MODE_LABEL[m]}
            </button>
          );
        })}
      </div>
    </div>
  );
}
