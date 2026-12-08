import type * as React from "react";
import { cn } from "cn";

export function EmptyState({
  icon,
  title,
  children,
  action,
  className,
}: {
  icon: React.ReactNode;
  title: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-3 rounded-3xl border-2 border-dashed border-ink/40 bg-paper/60 px-6 py-10 text-center",
        className,
      )}
    >
      <span className="flex size-14 -rotate-3 items-center justify-center rounded-2xl border-2 border-ink bg-pop-yellow shadow-pop-sm [&_svg]:size-7">
        {icon}
      </span>
      <h3 className="text-lg font-extrabold">{title}</h3>
      {children && <p className="max-w-sm text-sm font-medium text-muted-foreground">{children}</p>}
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}
