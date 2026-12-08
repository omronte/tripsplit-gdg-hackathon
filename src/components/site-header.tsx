import { LogOut } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { MemberAvatar } from "@/components/member-avatar";
import { Button } from "@/components/ui/button";
import { signOutAction } from "@/server/actions/auth";
import type { SessionUser } from "@/server/session";

export function SiteHeader({ user }: { user: SessionUser | null }) {
  return (
    <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
      <Link href={user ? "/trips" : "/"} className="rounded-xl" aria-label="TripKhata home">
        <Logo />
      </Link>
      {user ? (
        <div className="flex items-center gap-2">
          <span className="hidden items-center gap-2 text-sm font-bold sm:flex">
            <MemberAvatar name={user.name} color={0} image={user.image} size="sm" />
            {user.name}
            {user.isGuest && (
              <span className="text-xs font-semibold text-muted-foreground">(guest)</span>
            )}
          </span>
          <form action={signOutAction}>
            <Button variant="ghost" size="sm" type="submit">
              <LogOut /> Sign out
            </Button>
          </form>
        </div>
      ) : (
        <Button variant="outline" size="sm" render={<Link href="/signin" />}>
          Sign in
        </Button>
      )}
    </header>
  );
}
