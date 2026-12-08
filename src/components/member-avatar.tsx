import { MEMBER_COLORS } from "@/lib/constants";
import { initials } from "@/lib/format";
import { cn } from "cn";

const SIZES = {
  xs: "size-6 text-[10px] border-[1.5px]",
  sm: "size-8 text-xs",
  md: "size-10 text-sm",
  lg: "size-12 text-base",
  xl: "size-16 text-xl",
} as const;

export function MemberAvatar({
  name,
  color,
  image,
  size = "md",
  className,
  dimmed,
}: {
  name: string;
  color: number;
  image?: string | null;
  size?: keyof typeof SIZES;
  className?: string;
  dimmed?: boolean;
}) {
  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-ink font-extrabold text-ink",
        SIZES[size],
        dimmed && "opacity-45 grayscale",
        className,
      )}
      style={{ background: MEMBER_COLORS[color % MEMBER_COLORS.length] }}
      title={name}
    >
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image} alt="" className="size-full object-cover" referrerPolicy="no-referrer" />
      ) : (
        <span aria-hidden>{initials(name)}</span>
      )}
      <span className="sr-only">{name}</span>
    </span>
  );
}

export function AvatarStack({
  people,
  max = 5,
  size = "sm",
}: {
  people: { id: string; name: string; color: number; image?: string | null }[];
  max?: number;
  size?: keyof typeof SIZES;
}) {
  const shown = people.slice(0, max);
  const extra = people.length - shown.length;
  return (
    <span className="flex items-center">
      {shown.map((p, i) => (
        <MemberAvatar
          key={p.id}
          name={p.name}
          color={p.color}
          image={p.image}
          size={size}
          className={cn(i > 0 && "-ml-2")}
        />
      ))}
      {extra > 0 && (
        <span
          className={cn(
            "-ml-2 inline-flex items-center justify-center rounded-full border-2 border-ink bg-paper font-bold",
            SIZES[size],
          )}
        >
          +{extra}
        </span>
      )}
    </span>
  );
}
