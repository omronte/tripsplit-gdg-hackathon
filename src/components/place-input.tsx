"use client";

import { MapPin } from "lucide-react";
import * as React from "react";
import { Input } from "@/components/ui/input";
import { searchPlaces, type PlaceHit } from "@/lib/places";
import { cn } from "cn";

/**
 * Text input with place suggestions. Typing is always allowed; picking a
 * suggestion also gives coordinates. If the place service is down the field
 * just behaves like a normal input.
 */
export function PlaceInput({
  id,
  value,
  onChange,
  onPick,
  placeholder,
  autoFocus,
  className,
  near,
  "aria-invalid": ariaInvalid,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  onPick: (hit: PlaceHit) => void;
  placeholder?: string;
  autoFocus?: boolean;
  className?: string;
  /** Bias suggestions toward this point (e.g. the trip's other stops). */
  near?: { lat: number; lng: number } | null;
  "aria-invalid"?: boolean;
}) {
  const [hits, setHits] = React.useState<PlaceHit[]>([]);
  const nearRef = React.useRef(near);
  React.useEffect(() => {
    nearRef.current = near;
  }, [near]);
  const [open, setOpen] = React.useState(false);
  const [active, setActive] = React.useState(-1);
  const [typed, setTyped] = React.useState(false);
  const listId = `${id}-suggestions`;
  // Suggestions only make sense for what the user is currently typing.
  const searching = typed && value.trim().length >= 2;
  const visible = searching ? hits : [];

  React.useEffect(() => {
    if (!typed || value.trim().length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await searchPlaces(value, { signal: controller.signal, near: nearRef.current });
        setHits(res);
        setActive(-1);
        setOpen(res.length > 0);
      } catch {
        // Offline / rate-limited: keep it a plain text field.
        setHits([]);
      }
    }, 280);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [value, typed]);

  function pick(hit: PlaceHit) {
    onPick(hit);
    setOpen(false);
    setTyped(false);
    setHits([]);
  }

  return (
    <div className="relative">
      <Input
        id={id}
        role="combobox"
        aria-expanded={open && visible.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        aria-invalid={ariaInvalid}
        autoComplete="off"
        autoFocus={autoFocus}
        placeholder={placeholder}
        value={value}
        maxLength={80}
        className={className}
        onChange={(e) => {
          setTyped(true);
          onChange(e.target.value);
        }}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onFocus={() => visible.length && setOpen(true)}
        onKeyDown={(e) => {
          if (!open || !visible.length) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((a) => (a + 1) % hits.length);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => (a <= 0 ? hits.length - 1 : a - 1));
          } else if (e.key === "Enter" && active >= 0) {
            e.preventDefault();
            pick(hits[active]);
          } else if (e.key === "Escape") {
            e.stopPropagation();
            setOpen(false);
          }
        }}
      />
      {open && visible.length > 0 && (
        <ul
          id={listId}
          role="listbox"
          className="absolute inset-x-0 top-full z-50 mt-1.5 overflow-hidden rounded-2xl border-2 border-ink bg-paper p-1 shadow-pop"
        >
          {visible.map((h, i) => (
            <li
              key={`${h.name}-${h.lat}-${h.lng}`}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(h)}
              className={cn(
                "flex cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2",
                i === active ? "bg-pop-yellow" : "hover:bg-cream",
              )}
            >
              <MapPin className="size-4 shrink-0" />
              <span className="min-w-0">
                <span className="block truncate text-sm font-bold">{h.name}</span>
                {h.detail && (
                  <span className="block truncate text-xs font-medium text-muted-foreground">
                    {h.detail}
                  </span>
                )}
              </span>
            </li>
          ))}
          <li
            className="px-2.5 pt-1 pb-0.5 text-[10px] font-semibold text-muted-foreground"
            aria-hidden
          >
            Places © OpenStreetMap contributors
          </li>
        </ul>
      )}
    </div>
  );
}
