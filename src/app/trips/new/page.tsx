import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { NewTripForm } from "@/components/new-trip-form";
import { SiteHeader } from "@/components/site-header";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "New trip · TripKhata" };

export default async function NewTripPage() {
  const user = await requireUser("/trips/new");
  return (
    <>
      <SiteHeader user={user} />
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-2xl flex-1 px-4 pb-16 sm:px-6">
        <Link
          href="/trips"
          className="mb-3 inline-flex items-center gap-1 text-sm font-bold text-muted-foreground hover:text-ink"
        >
          <ChevronLeft className="size-4" /> Your trips
        </Link>
        <h1 className="text-4xl font-extrabold tracking-tight">Plan a new trip</h1>
        <p className="mt-1 mb-6 font-semibold text-muted-foreground">
          You&apos;ll be the trip admin. Invite everyone with a link once it&apos;s created.
        </p>
        <div className="rounded-[28px] border-2 border-ink bg-paper p-5 shadow-pop sm:p-7">
          <NewTripForm defaultName={user.name} />
        </div>
      </main>
    </>
  );
}
