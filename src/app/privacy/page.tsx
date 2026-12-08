import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { getSessionUser } from "@/server/session";

export const metadata: Metadata = { title: "Privacy · TripKhata" };

export default async function PrivacyPage() {
  const user = await getSessionUser();
  return (
    <>
      <SiteHeader user={user} />
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-2xl flex-1 px-4 pb-16 sm:px-6">
        <article className="rounded-[28px] border-2 border-ink bg-paper p-6 shadow-pop sm:p-8 [&_h2]:mt-6 [&_h2]:mb-2 [&_h2]:text-xl [&_h2]:font-extrabold [&_li]:mt-1 [&_p]:mt-2 [&_p]:font-medium [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:font-medium">
          <h1 className="text-3xl font-extrabold tracking-tight">Privacy</h1>
          <p className="text-sm text-muted-foreground">Last updated 8 December 2026</p>
          <p>
            TripKhata is a hackathon project for planning group trips and splitting costs. This page
            explains what it stores and why. In short: only what&apos;s needed to run your trips,
            never sold, never used for ads.
          </p>

          <h2>What we store</h2>
          <ul>
            <li>
              <strong>Your account:</strong> if you sign in with Google, your name, email address
              and profile picture (from Google). If you continue as a guest, just the name you type.
            </li>
            <li>
              <strong>Trip data you and your group enter:</strong> trip details, stops and notes,
              expenses, who paid and who shared them, payments, UPI IDs you choose to add, and an
              activity log of changes.
            </li>
            <li>
              <strong>A sign-in cookie</strong> so you stay signed in. No tracking or advertising
              cookies.
            </li>
          </ul>

          <h2>Who can see it</h2>
          <p>
            A trip is visible only to people who joined it with its invite link or code. Anyone with
            the link can join, so share it only with your group. A trip admin can reset the link at
            any time.
          </p>

          <h2>Third-party services</h2>
          <ul>
            <li>Google, for sign-in (only if you choose it).</li>
            <li>
              Photon / OpenStreetMap, to look up place names you type for stops (only the place name
              is sent), and OpenStreetMap map tiles to draw the route map.
            </li>
            <li>
              Anthropic (Claude), to suggest places to visit and local food when you open Ideas on a
              stop. Only the stop&apos;s name, its location and the names of the trip&apos;s first
              and last stops are sent — never people&apos;s names, notes or money. Suggestions are
              saved and reused for the same place on other trips.
            </li>
            <li>The cloud host and database that run the app.</li>
          </ul>

          <h2>Deleting data</h2>
          <p>
            A trip admin can delete a trip and everything in it from the trip&apos;s settings. To
            delete your account, contact the project owner through the GitHub repository.
          </p>
        </article>
      </main>
    </>
  );
}
