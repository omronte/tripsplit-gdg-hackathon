import { Sparkles } from "lucide-react";
import type { Metadata } from "next";
import { DemoLauncher } from "@/components/demo-launcher";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { startDemo } from "@/server/actions/auth";
import { getSessionUser } from "@/server/session";

export const metadata: Metadata = { title: "Demo trip · TripKhata" };

export default async function DemoPage({ searchParams }: PageProps<"/demo">) {
  const user = await getSessionUser();
  const { fresh } = await searchParams;
  return (
    <>
      <SiteHeader user={user} />
      <main
        id="main"
        tabIndex={-1}
        className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-4 pb-16"
      >
        <div className="rounded-[28px] border-2 border-ink bg-paper p-6 text-center shadow-pop-lg sm:p-8">
          <span className="mx-auto mb-4 flex size-16 -rotate-6 items-center justify-center rounded-2xl border-2 border-ink bg-pop-yellow shadow-pop-sm">
            <Sparkles className="size-8" />
          </span>
          <h1 className="text-3xl font-extrabold tracking-tight">Rajasthan Trip demo</h1>
          <p className="mt-2 font-semibold text-muted-foreground">
            Delhi → Jaipur → Ajmer → Pushkar → Udaipur with Aman, Riya, Karan — and Neha, who joins
            on Day 4. You play Aman, the trip admin. It&apos;s your own copy, so change anything.
          </p>
          <div className="mt-6">
            {user ? (
              <DemoLauncher fresh={fresh === "1"} />
            ) : (
              <form action={startDemo}>
                <Button type="submit" size="lg" className="w-full">
                  <Sparkles /> Open the demo
                </Button>
              </form>
            )}
          </div>
        </div>
      </main>
    </>
  );
}
