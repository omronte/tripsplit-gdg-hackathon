import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { googleEnabled } from "@/auth";
import { GuestForm } from "@/components/guest-form";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { signInWithGoogle } from "@/server/actions/auth";
import { getSessionUser } from "@/server/session";
import { GoogleMark } from "@/components/google-mark";

export const metadata: Metadata = { title: "Sign in · TripKhata" };

const ERRORS: Record<string, string> = {
  OAuthAccountNotLinked: "That email is already linked to another sign-in method.",
  AccessDenied: "Google sign-in was cancelled or isn't allowed for this account yet.",
  Configuration: "Sign-in isn't configured correctly on the server. Try continuing as a guest.",
};

export default async function SignInPage({ searchParams }: PageProps<"/signin">) {
  const params = await searchParams;
  const raw = typeof params.callbackUrl === "string" ? params.callbackUrl : "/trips";
  const callbackUrl = raw.startsWith("/") && !raw.startsWith("//") ? raw : "/trips";
  const user = await getSessionUser();
  if (user) redirect(callbackUrl);
  const error =
    typeof params.error === "string"
      ? (ERRORS[params.error] ?? "Sign-in failed. Please try again.")
      : null;
  const joining = callbackUrl.startsWith("/join/");

  return (
    <>
      <SiteHeader user={null} />
      <main
        id="main"
        tabIndex={-1}
        className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 pb-16"
      >
        <div className="rounded-[28px] border-2 border-ink bg-paper p-6 shadow-pop-lg sm:p-8">
          <h1 className="text-3xl font-extrabold tracking-tight">
            {joining ? "Join the trip" : "Welcome aboard"}
          </h1>
          <p className="mt-1 font-semibold text-muted-foreground">
            {joining
              ? "Sign in so your group knows who you are."
              : "Sign in to plan trips and split costs with your group."}
          </p>
          {error && (
            <p
              role="alert"
              className="mt-4 rounded-2xl border-2 border-ink bg-pop-pink p-3 text-sm font-bold"
            >
              {error}
            </p>
          )}
          <div className="mt-6 flex flex-col gap-5">
            {googleEnabled && (
              <>
                <form action={signInWithGoogle}>
                  <input type="hidden" name="callbackUrl" value={callbackUrl} />
                  <Button type="submit" variant="outline" size="lg" className="w-full bg-paper">
                    <GoogleMark /> Continue with Google
                  </Button>
                </form>
                <div className="flex items-center gap-3 text-xs font-bold text-muted-foreground">
                  <span className="h-0.5 flex-1 bg-hairline" /> or try it as a guest{" "}
                  <span className="h-0.5 flex-1 bg-hairline" />
                </div>
              </>
            )}
            <GuestForm callbackUrl={callbackUrl} />
            <p className="text-xs font-semibold text-muted-foreground">
              Guests need no account — just a name. Guest sessions last 60 days on this device.{" "}
              <Link href="/privacy" className="underline">
                Privacy
              </Link>
            </p>
          </div>
        </div>
      </main>
    </>
  );
}
