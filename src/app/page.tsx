"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";

type Person = { id: string; name: string };
type Trip = {
  id: string;
  name: string;
  origin: string;
  destination: string;
  startDate: string;
  endDate: string;
  currency: string;
  joinCode: string;
};

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: { "content-type": "application/json", ...init?.headers },
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error ?? "The request could not be completed.");
  return body as T;
}

export default function HomePage() {
  const router = useRouter();
  const [person, setPerson] = useState<Person | null>(null);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const inviteHandled = useRef(false);

  const load = useCallback(async () => {
    try {
      const state = await requestJson<{ person: Person | null; trips: Trip[] }>("/api/session");
      setPerson(state.person);
      setTrips(state.trips ?? []);
      setError("");
      const code = new URLSearchParams(window.location.search).get("join");
      if (state.person && code && !inviteHandled.current) {
        inviteHandled.current = true;
        const joined = await requestJson<{ journeyId: string }>("/api/join", {
          method: "POST",
          body: JSON.stringify({ code }),
        });
        router.push(`/journey/${joined.journeyId}`);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load journeys.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function createProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await requestJson("/api/session", {
        method: "POST",
        body: JSON.stringify({ name: form.get("name") }),
      });
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not create your profile.");
    }
  }

  async function createTrip(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      const result = await requestJson<{ journeyId: string }>("/api/trips", {
        method: "POST",
        body: JSON.stringify({
          name: form.get("name"),
          origin: form.get("origin"),
          destination: form.get("destination"),
          startDate: form.get("startDate"),
          endDate: form.get("endDate"),
          currency: form.get("currency"),
        }),
      });
      router.push(`/journey/${result.journeyId}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not create the journey.");
    }
  }

  async function joinTrip(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      const result = await requestJson<{ journeyId: string }>("/api/join", {
        method: "POST",
        body: JSON.stringify({ code: form.get("code") }),
      });
      router.push(`/journey/${result.journeyId}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not join this journey.");
    }
  }

  async function createDemo() {
    try {
      const result = await requestJson<{ journeyId: string }>("/api/demo", { method: "POST" });
      router.push(`/journey/${result.journeyId}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not create the sample journey.");
    }
  }

  return (
    <main>
      <div className="wrap">
        <header className="topbar">
          <Link className="brand" href="/" aria-label="TripSplit home">
            <span className="brand-mark">S</span>TripSplit
          </Link>
          <span className="eyebrow">Group journeys, made clearer</span>
        </header>
        {!person ? (
          <section className="hero">
            <div>
              <div className="eyebrow">A shared travel journal</div>
              <h1>
                Make the plan.
                <br />
                <em>Keep it fair.</em>
              </h1>
              <p className="lede">
                Bring the route, the people and the shared costs into one place. TripSplit turns the
                running details into useful next steps, so the group can spend less time sorting
                things out.
              </p>
              <div className="actions">
                <a className="button" href="#start">
                  Start a journey <span aria-hidden>↗</span>
                </a>
                <a className="button secondary" href="#how">
                  See how it works
                </a>
              </div>
            </div>
            <JournalCard />
          </section>
        ) : (
          <section className="dashboard">
            <div className="dash-head">
              <div>
                <div className="eyebrow">Your travel desk</div>
                <h1>Welcome, {person.name.split(" ")[0]}.</h1>
                <p className="muted">Pick up a journey or sketch out the next one.</p>
              </div>
              <span className="status">Guest profile saved</span>
            </div>
            {error && (
              <p className="notice" role="alert">
                {error}
              </p>
            )}
            <div className="layout-grid">
              <section className="panel">
                <h2 className="serif">Your journeys</h2>
                {loading ? (
                  <p className="muted">Loading your saved journeys…</p>
                ) : trips.length ? (
                  <div className="trip-list">
                    {trips.map((trip) => (
                      <Link className="trip-card" key={trip.id} href={`/journey/${trip.id}`}>
                        <span>
                          <h3>{trip.name}</h3>
                          <span className="muted">
                            {trip.origin} → {trip.destination} · {trip.startDate} – {trip.endDate}
                          </span>
                        </span>
                        <span className="button small secondary">Open journey ↗</span>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <div className="empty" style={{ marginTop: 16 }}>
                    No journeys yet. Create one, join with an invite code, or{" "}
                    <button className="text-button" type="button" onClick={createDemo}>
                      open a sample journey
                    </button>
                    .
                  </div>
                )}
              </section>
              <div className="stack">
                <section className="panel">
                  <h2 className="serif">Start a journey</h2>
                  <form className="form" onSubmit={createTrip}>
                    <label className="field">
                      Journey name
                      <input
                        required
                        name="name"
                        minLength={2}
                        maxLength={80}
                        placeholder="Coastal weekend"
                      />
                    </label>
                    <div className="form-row">
                      <label className="field">
                        Starting point
                        <input required name="origin" placeholder="Pune" />
                      </label>
                      <label className="field">
                        Final stop
                        <input required name="destination" placeholder="Goa" />
                      </label>
                    </div>
                    <div className="form-row">
                      <label className="field">
                        First day
                        <input
                          required
                          type="date"
                          name="startDate"
                          defaultValue={new Date().toISOString().slice(0, 10)}
                        />
                      </label>
                      <label className="field">
                        Last day
                        <input required type="date" name="endDate" />
                      </label>
                    </div>
                    <label className="field">
                      Base currency
                      <select name="currency">
                        <option>INR</option>
                        <option>USD</option>
                        <option>EUR</option>
                        <option>GBP</option>
                      </select>
                    </label>
                    <button className="button" type="submit">
                      Create journey
                    </button>
                  </form>
                </section>
                <section className="panel">
                  <h2 className="serif">Have an invite?</h2>
                  <form className="form" onSubmit={joinTrip}>
                    <label className="field">
                      Journey code
                      <input
                        required
                        name="code"
                        minLength={8}
                        maxLength={8}
                        placeholder="8-character code"
                      />
                    </label>
                    <button className="button secondary" type="submit">
                      Join the group
                    </button>
                  </form>
                </section>
              </div>
            </div>
          </section>
        )}
        {!person && (
          <>
            <section id="how" className="section">
              <div className="section-heading">
                <div>
                  <div className="eyebrow">Designed for the group</div>
                  <h2>One plan. Fewer loose ends.</h2>
                </div>
                <p className="muted">Practical decisions, grounded in your journey.</p>
              </div>
              <div className="feature-grid">
                <Feature
                  icon="⌖"
                  title="Routes that can change"
                  body="Keep origin, destination and stops together. Update the travel mode when plans shift."
                />
                <Feature
                  icon="◷"
                  title="Costs that know the dates"
                  body="A friend who joins later is not silently assigned costs from before they arrived."
                />
                <Feature
                  icon="↗"
                  title="A guide that reads the room"
                  body="Contextual prompts reflect the group's budget, route progress and running balances."
                />
              </div>
            </section>
            <section id="start" className="section">
              <div className="layout-grid">
                <div>
                  <div className="eyebrow">Get started</div>
                  <h2 className="serif" style={{ fontSize: 44, margin: "8px 0" }}>
                    Put a name to the trip.
                  </h2>
                  <p className="lede">
                    A lightweight guest profile keeps your journeys available on this browser.
                    Invite your group with the journey code.
                  </p>
                </div>
                <section className="panel">
                  <h2 className="serif">Your travel name</h2>
                  <form className="form" onSubmit={createProfile}>
                    <label className="field">
                      How should your group see you?
                      <input
                        name="name"
                        required
                        maxLength={48}
                        autoComplete="name"
                        placeholder="Your name"
                      />
                    </label>
                    <button className="button orange" type="submit">
                      Continue as guest
                    </button>
                  </form>
                </section>
              </div>
            </section>
          </>
        )}
        {error && !person && (
          <div className="wrap">
            <p className="notice" role="alert">
              {error}
            </p>
          </div>
        )}
        <footer className="footer">
          TripSplit · Group travel planning and expense sharing · Data is stored securely when a
          database is configured.
        </footer>
      </div>
    </main>
  );
}

function Feature({ icon, title, body }: { icon: string; title: string; body: string }) {
  return (
    <article className="feature">
      <span className="icon" aria-hidden>
        {icon}
      </span>
      <h3>{title}</h3>
      <p>{body}</p>
    </article>
  );
}

function JournalCard() {
  return (
    <aside className="story" aria-label="Illustration of a group itinerary and shared balance">
      <div className="story-head">
        <div>
          <div className="eyebrow">Field notes · 04 days</div>
          <h2 className="story-title">The long weekend</h2>
        </div>
        <span className="status">In progress</span>
      </div>
      <div className="stops-line">
        <RouteStop index="01" name="Pune" meta="Gathering point" />
        <div className="route-line" />
        <RouteStop index="02" name="Mahabaleshwar" meta="Road · 2 nights" />
        <div className="route-line" />
        <RouteStop index="03" name="Goa" meta="Final stop · beach day" />
      </div>
      <div className="balance-note">
        <span>
          <span className="eyebrow">Group costs so far</span>
          <br />
          <span className="muted">Shared by 4 companions</span>
        </span>
        <strong>₹8,460</strong>
      </div>
    </aside>
  );
}

function RouteStop({ index, name, meta }: { index: string; name: string; meta: string }) {
  return (
    <div className="route-point">
      <span className="route-dot">{index}</span>
      <span>
        <span className="route-name">{name}</span>
        <br />
        <span className="route-meta">{meta}</span>
      </span>
      <span aria-hidden style={{ color: "var(--green)" }}>
        ↗
      </span>
    </div>
  );
}
