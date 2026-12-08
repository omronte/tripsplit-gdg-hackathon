"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { calculateAccounts, minimizePayments, type AccountLine } from "@/lib/ledger";

type Member = {
  id: string;
  displayName: string;
  role: string;
  activeFrom: string;
  activeUntil: string | null;
  personId: string;
};
type Stop = {
  id: string;
  label: string;
  position: number;
  modeFromPrevious: string | null;
  note: string | null;
};
type Expense = {
  id: string;
  title: string;
  amountMinor: number;
  category: string;
  spentOn: string;
  payerId: string;
  participantIds: string[];
};
type JourneyPayload = {
  journey: {
    id: string;
    name: string;
    origin: string;
    destination: string;
    startDate: string;
    endDate: string;
    currency: string;
    joinCode: string;
    budgetMinor: number | null;
  };
  rosterRows: Member[];
  route: Stop[];
  expenses: Expense[];
  accounts: AccountLine[];
  totalMinor: number;
  guide: string[];
  member: Member;
};

const modes = ["car", "bus", "train", "flight", "bike", "walk", "other"];
const categories = ["stay", "food", "transport", "activity", "other"];

async function send<T>(url: string, method = "GET", data?: unknown): Promise<T> {
  const response = await fetch(url, {
    method,
    headers: data ? { "content-type": "application/json" } : undefined,
    body: data ? JSON.stringify(data) : undefined,
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? "The request could not be completed.");
  return result as T;
}

function money(minor: number, currency: string) {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(minor / 100);
}

function activeForDate(member: Member, date: string) {
  return member.activeFrom <= date && (!member.activeUntil || date <= member.activeUntil);
}

export default function JourneyWorkspace({ journeyId }: { journeyId: string }) {
  const [data, setData] = useState<JourneyPayload | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    try {
      const result = await send<JourneyPayload>(`/api/trips/${journeyId}`);
      setData(result);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load journey details.");
    }
  }, [journeyId]);

  useEffect(() => {
    const initial = window.setTimeout(() => {
      void load();
    }, 0);
    const timer = window.setInterval(() => {
      void load();
    }, 8000);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(timer);
    };
  }, [load]);

  async function mutate(url: string, method: string, body?: unknown) {
    setBusy(true);
    try {
      await send(url, method, body);
      await load();
      return true;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The update could not be saved.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function addStop(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    const saved = await mutate(`/api/trips/${journeyId}/stops`, "POST", {
      label: form.get("label"),
      modeFromPrevious: form.get("modeFromPrevious"),
      note: form.get("note") ?? "",
    });
    if (saved) element.reset();
  }

  async function addExpense(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!data) return;
    const element = event.currentTarget;
    const form = new FormData(element);
    const participantIds = form.getAll("participantIds").map(String);
    const splitValues = Object.fromEntries(
      participantIds.map((id) => [id, String(form.get(`share-${id}`) ?? "")]),
    );
    const saved = await mutate(`/api/trips/${journeyId}/expenses`, "POST", {
      title: form.get("title"),
      amount: form.get("amount"),
      category: form.get("category"),
      spentOn: form.get("spentOn"),
      payerId: form.get("payerId"),
      participantIds,
      splitType: form.get("splitType"),
      splitValues,
    });
    if (saved) element.reset();
  }

  async function moveStop(stop: Stop, direction: -1 | 1) {
    await mutate(`/api/trips/${journeyId}/stops/${stop.id}`, "PATCH", {
      position: stop.position + direction,
    });
  }

  async function removeStop(stop: Stop) {
    if (window.confirm(`Remove ${stop.label} from this route?`)) {
      await mutate(`/api/trips/${journeyId}/stops/${stop.id}`, "DELETE");
    }
  }

  async function updateDeparture(member: Member) {
    const requested = window.prompt(
      `Last day ${member.displayName} shares costs (YYYY-MM-DD). Leave blank to clear departure:`,
      member.activeUntil ?? "",
    );
    if (requested === null) return;
    await mutate(`/api/trips/${journeyId}/people/${member.id}`, "PATCH", {
      activeUntil: requested.trim() || null,
    });
  }

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}/?join=${data?.journey.joinCode ?? ""}`,
      );
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Clipboard access was blocked. Share the invite code instead.");
    }
  }

  const accounts = useMemo(
    () =>
      data
        ? calculateAccounts(
            data.rosterRows.map((member) => ({
              id: member.id,
              name: member.displayName,
              activeFrom: member.activeFrom,
              activeUntil: member.activeUntil,
            })),
            data.expenses.map((expense) => ({
              id: expense.id,
              title: expense.title,
              amountMinor: expense.amountMinor,
              spentOn: expense.spentOn,
              payerId: expense.payerId,
              participantIds: expense.participantIds,
              category: expense.category,
            })),
          )
        : [],
    [data],
  );
  const payments = useMemo(() => (accounts.length ? minimizePayments(accounts) : []), [accounts]);

  if (!data)
    return (
      <main className="wrap dashboard">
        <Link className="brand" href="/">
          <span className="brand-mark">S</span>TripSplit
        </Link>
        <p className="panel" style={{ marginTop: 24 }}>
          {error || "Loading your journey…"}
        </p>
        <Link className="button secondary" href="/">
          Back to journeys
        </Link>
      </main>
    );

  const { journey, member, rosterRows, route, expenses } = data;
  const today = new Date().toISOString().slice(0, 10);
  const expenseDateDefault =
    today < journey.startDate
      ? journey.startDate
      : today > journey.endDate
        ? journey.endDate
        : today;
  return (
    <main className="wrap dashboard">
      <header className="topbar">
        <Link className="brand" href="/">
          <span className="brand-mark">S</span>TripSplit
        </Link>
        <button className="button small secondary" onClick={copyInvite}>
          {copied ? "Invite link copied" : "Share journey"}
        </button>
      </header>
      <div className="journey-head">
        <div>
          <div className="eyebrow">
            {journey.startDate} — {journey.endDate} · {journey.currency}
          </div>
          <h1>{journey.name}</h1>
          <p className="muted">
            {journey.origin} → {journey.destination} · Invite code{" "}
            <strong>{journey.joinCode}</strong> · Viewing as {member.displayName}
          </p>
        </div>
        <span className="status">Syncs every few seconds</span>
      </div>
      <nav className="tabbar" aria-label="Journey sections">
        <a href="#overview" aria-current="page">
          Overview
        </a>
        <a href="#route">Route</a>
        <a href="#expenses">Expenses</a>
        <a href="#people">People</a>
        <a href="#settle">Settle-up</a>
      </nav>
      {error && (
        <p className="notice" role="alert" style={{ marginTop: 14 }}>
          {error}
        </p>
      )}

      <section id="overview" className="overview-grid">
        <article className="panel">
          <div className="eyebrow">Journey pulse</div>
          <h2 className="serif" style={{ fontSize: 29, marginTop: 5 }}>
            What matters now
          </h2>
          <div className="metric-grid">
            <Metric label="Shared spend" value={money(data.totalMinor, journey.currency)} />
            <Metric label="Route stops" value={String(route.length)} />
            <Metric label="Companions" value={String(rosterRows.length)} />
          </div>
          {journey.budgetMinor && (
            <p className="muted" style={{ marginTop: 12 }}>
              Budget: {money(journey.budgetMinor, journey.currency)} ·{" "}
              {Math.round((data.totalMinor / journey.budgetMinor) * 100)}% used
            </p>
          )}
        </article>
        <article className="panel">
          <div className="eyebrow">Trip guide · based on your data</div>
          <h2 className="serif" style={{ fontSize: 29, marginTop: 5 }}>
            A useful next step
          </h2>
          <div className="advice">
            {data.guide.map((item) => (
              <div className="advice-item" key={item}>
                {item}
              </div>
            ))}
          </div>
        </article>
      </section>

      <section id="route" className="panel" style={{ marginTop: 16 }}>
        <div className="section-heading">
          <div>
            <div className="eyebrow">Shared itinerary</div>
            <h2>Route notes</h2>
          </div>
          <span className="muted">{route.length} places in order</span>
        </div>
        {route.map((stop) => (
          <div className="stop-row" key={stop.id}>
            <div className="stop-main">
              <span className="stop-index">{String(stop.position + 1).padStart(2, "0")}</span>
              <span>
                <strong>{stop.label}</strong>
                <br />
                <span className="muted">
                  {stop.position === 0
                    ? "Starting point"
                    : stop.position === route.length - 1
                      ? "Final stop"
                      : `${stop.modeFromPrevious ?? "car"} leg`}
                  {stop.note ? ` · ${stop.note}` : ""}
                </span>
              </span>
            </div>
            <div className="actions" style={{ margin: 0, gap: 5 }}>
              {stop.position > 0 && (
                <label className="sr-only" htmlFor={`mode-${stop.id}`}>
                  Travel mode into {stop.label}
                </label>
              )}
              {stop.position > 0 && (
                <select
                  id={`mode-${stop.id}`}
                  aria-label={`Travel mode into ${stop.label}`}
                  value={stop.modeFromPrevious ?? "car"}
                  onChange={(event) =>
                    void mutate(`/api/trips/${journeyId}/stops/${stop.id}`, "PATCH", {
                      modeFromPrevious: event.target.value,
                    })
                  }
                >
                  {modes.map((mode) => (
                    <option key={mode} value={mode}>
                      {mode}
                    </option>
                  ))}
                </select>
              )}
              {stop.position > 1 && (
                <button
                  className="button small secondary"
                  disabled={busy}
                  onClick={() => moveStop(stop, -1)}
                  aria-label={`Move ${stop.label} earlier`}
                >
                  ↑
                </button>
              )}
              {stop.position < route.length - 2 && (
                <button
                  className="button small secondary"
                  disabled={busy}
                  onClick={() => moveStop(stop, 1)}
                  aria-label={`Move ${stop.label} later`}
                >
                  ↓
                </button>
              )}
              {stop.position > 0 && stop.position < route.length - 1 && (
                <button
                  className="button small secondary"
                  disabled={busy}
                  onClick={() => removeStop(stop)}
                >
                  Remove
                </button>
              )}
            </div>
          </div>
        ))}
        <form className="form" onSubmit={addStop}>
          <div className="form-row">
            <label className="field">
              Add a stop
              <input
                name="label"
                required
                minLength={2}
                maxLength={90}
                placeholder="A place along the way"
              />
            </label>
            <label className="field">
              Travel mode into this stop
              <select name="modeFromPrevious">
                {modes.map((mode) => (
                  <option key={mode} value={mode}>
                    {mode}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="field">
            Note (optional)
            <input name="note" maxLength={400} placeholder="Check-in, meeting point, or reminder" />
          </label>
          <button className="button small" disabled={busy}>
            Add route stop
          </button>
        </form>
      </section>

      <section id="expenses" className="overview-grid" style={{ marginTop: 16 }}>
        <article className="panel">
          <div className="section-heading">
            <div>
              <div className="eyebrow">Shared ledger</div>
              <h2>Recent costs</h2>
            </div>
            <span className="muted">{expenses.length} entries</span>
          </div>
          {expenses.length ? (
            expenses
              .slice()
              .reverse()
              .map((expense) => {
                const payer =
                  rosterRows.find((entry) => entry.id === expense.payerId)?.displayName ??
                  "Companion";
                return (
                  <div className="expense-row" key={expense.id}>
                    <div className="expense-main">
                      <span className="stop-index">₹</span>
                      <span>
                        <strong>{expense.title}</strong>
                        <br />
                        <span className="muted">
                          {expense.spentOn} · {expense.category} · paid by {payer}
                        </span>
                      </span>
                    </div>
                    <strong className="cost">{money(expense.amountMinor, journey.currency)}</strong>
                  </div>
                );
              })
          ) : (
            <div className="empty">
              The ledger is clear so far. Record a shared cost when one comes up.
            </div>
          )}
        </article>
        <article className="panel">
          <div className="eyebrow">Add to the ledger</div>
          <h2 className="serif" style={{ fontSize: 29, marginTop: 5 }}>
            New shared cost
          </h2>
          <ExpenseForm
            journeyId={journeyId}
            roster={rosterRows}
            member={member}
            date={expenseDateDefault}
            startDate={journey.startDate}
            endDate={journey.endDate}
            busy={busy}
            onSubmit={addExpense}
          />
        </article>
      </section>

      <section id="people" className="panel" style={{ marginTop: 16 }}>
        <div className="section-heading">
          <div>
            <div className="eyebrow">Who is travelling</div>
            <h2>Companions</h2>
          </div>
          <span className="muted">Joined from date is included in auto-splits</span>
        </div>
        {rosterRows.map((entry) => (
          <div className="member-row" key={entry.id}>
            <span>
              <strong>{entry.displayName}</strong> <span className="status">{entry.role}</span>
              <br />
              <span className="muted">
                Shares from {entry.activeFrom}
                {entry.activeUntil ? ` through ${entry.activeUntil}` : ""}
              </span>
            </span>
            {member.role === "admin" && entry.id !== member.id && (
              <button className="button small secondary" onClick={() => updateDeparture(entry)}>
                Set last day
              </button>
            )}
          </div>
        ))}
      </section>

      <section id="settle" className="overview-grid" style={{ marginTop: 16 }}>
        <article className="panel">
          <div className="eyebrow">Balances · {journey.currency}</div>
          <h2 className="serif" style={{ fontSize: 29, marginTop: 5 }}>
            Paid versus shared
          </h2>
          {accounts.map((line) => (
            <div className="member-row" key={line.personId}>
              <span>
                <strong>{line.name}</strong>
                <br />
                <span className="muted">
                  Paid {money(line.paidMinor, journey.currency)} · Share{" "}
                  {money(line.shareMinor, journey.currency)}
                </span>
              </span>
              <strong
                className={`cost ${line.netMinor > 0 ? "balance-positive" : line.netMinor < 0 ? "balance-negative" : ""}`}
              >
                {line.netMinor > 0 ? "+" : ""}
                {money(line.netMinor, journey.currency)}
              </strong>
            </div>
          ))}
        </article>
        <article className="panel">
          <div className="eyebrow">Suggested transfers</div>
          <h2 className="serif" style={{ fontSize: 29, marginTop: 5 }}>
            Simplified settle-up
          </h2>
          {payments.length ? (
            payments.map((payment, index) => (
              <div className="expense-row" key={`${payment.fromId}-${payment.toId}-${index}`}>
                <span>
                  {accounts.find((line) => line.personId === payment.fromId)?.name} →{" "}
                  {accounts.find((line) => line.personId === payment.toId)?.name}
                </span>
                <strong className="cost">{money(payment.amountMinor, journey.currency)}</strong>
              </div>
            ))
          ) : (
            <div className="empty">Everyone is even at the moment.</div>
          )}
          <p className="muted" style={{ marginTop: 12 }}>
            Suggestions only; payments happen outside TripSplit.
          </p>
        </article>
      </section>
      <footer className="footer">
        <Link href="/">← Back to travel desk</Link> · TripSplit · Shared journey data refreshes
        automatically.
      </footer>
    </main>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="metric">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function ExpenseForm({
  journeyId,
  roster,
  member,
  date,
  startDate,
  endDate,
  busy,
  onSubmit,
}: {
  journeyId: string;
  roster: Member[];
  member: Member;
  date: string;
  startDate: string;
  endDate: string;
  busy: boolean;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const [selectedDate, setSelectedDate] = useState(date);
  const [splitType, setSplitType] = useState<"equal" | "exact">("equal");
  const eligible = roster.filter((entry) => activeForDate(entry, selectedDate));
  return (
    <form className="form" onSubmit={onSubmit}>
      <label className="field">
        What was it for?
        <input
          name="title"
          required
          minLength={2}
          maxLength={90}
          placeholder="Dinner, tickets, fuel…"
        />
      </label>
      <div className="form-row">
        <label className="field">
          Amount
          <input
            name="amount"
            required
            inputMode="decimal"
            pattern="\\d{1,9}(\\.\\d{1,2})?"
            placeholder="0.00"
          />
        </label>
        <label className="field">
          Category
          <select name="category">
            {categories.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="field">
        Trip day
        <input
          type="date"
          name="spentOn"
          required
          min={startDate}
          max={endDate}
          value={selectedDate}
          onChange={(event) => setSelectedDate(event.target.value)}
        />
      </label>
      <label className="field">
        Who paid?
        <select name="payerId" defaultValue={member.id}>
          {roster.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.displayName}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        Split method
        <select
          name="splitType"
          value={splitType}
          onChange={(event) => setSplitType(event.target.value as "equal" | "exact")}
        >
          <option value="equal">Split equally</option>
          <option value="exact">Enter exact shares</option>
        </select>
      </label>
      <fieldset className="people-checks" key={`${selectedDate}-${splitType}`}>
        <legend className="field">People sharing this cost</legend>
        {eligible.map((entry) => (
          <div key={entry.id} className={splitType === "exact" ? "form-row" : undefined}>
            <label>
              <input type="checkbox" name="participantIds" value={entry.id} defaultChecked />
              {entry.displayName}
              {entry.role === "admin" ? " · admin" : ""}
            </label>
            {splitType === "exact" && (
              <label className="field">
                Exact share
                <input
                  name={`share-${entry.id}`}
                  inputMode="decimal"
                  pattern="\\d{1,9}(\\.\\d{1,2})?"
                  defaultValue="0.00"
                  aria-label={`${entry.displayName} exact share`}
                />
              </label>
            )}
          </div>
        ))}
      </fieldset>
      <button className="button orange" disabled={busy || !eligible.length}>
        Add expense
      </button>
      <span className="muted">People joining later are not selected for earlier dates.</span>
      <input type="hidden" name="journeyId" value={journeyId} />
    </form>
  );
}
