import {
  BedDouble,
  Bike,
  Bus,
  CarTaxiFront,
  CircleHelp,
  Footprints,
  Plane,
  Shapes,
  Ship,
  ShoppingBag,
  Ticket,
  TrainFront,
  UtensilsCrossed,
  Car,
  type LucideProps,
} from "lucide-react";
import type { Category, TravelMode } from "@/lib/constants";
import { CATEGORY_COLOR } from "@/lib/constants";
import { cn } from "cn";

const MODE_ICON = {
  car: Car,
  bus: Bus,
  train: TrainFront,
  flight: Plane,
  bike: Bike,
  walk: Footprints,
  ferry: Ship,
  other: CircleHelp,
} satisfies Record<TravelMode, unknown>;

export function ModeIcon({
  mode,
  ...props
}: { mode: TravelMode | null } & Omit<LucideProps, "mode">) {
  const Icon = mode ? MODE_ICON[mode] : CircleHelp;
  return <Icon strokeWidth={2.2} aria-hidden {...props} />;
}

const CATEGORY_ICON = {
  stay: BedDouble,
  food: UtensilsCrossed,
  transport: CarTaxiFront,
  activities: Ticket,
  shopping: ShoppingBag,
  other: Shapes,
} satisfies Record<Category, unknown>;

export function CategoryIcon({ category, ...props }: { category: Category } & LucideProps) {
  const Icon = CATEGORY_ICON[category];
  return <Icon strokeWidth={2.2} aria-hidden {...props} />;
}

/** Category icon inside a coloured sticker tile. */
export function CategoryTile({ category, className }: { category: Category; className?: string }) {
  const dark = category === "transport";
  return (
    <span
      className={cn(
        "flex size-10 shrink-0 items-center justify-center rounded-xl border-2 border-ink",
        dark ? "text-white" : "text-ink",
        className,
      )}
      style={{ background: CATEGORY_COLOR[category] }}
    >
      <CategoryIcon category={category} className="size-5" />
    </span>
  );
}
