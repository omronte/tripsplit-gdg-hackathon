# TripKhata

**A shared travel journal for routes, expenses and fair settlements.**

|             |                                                    |
| ----------- | -------------------------------------------------- |
| Live app    | https://tripsplit-gdg.azurewebsites.net            |
| Demo trip   | https://tripsplit-gdg.azurewebsites.net/demo       |
| Source code | https://github.com/omronte/tripsplit-gdg-hackathon |

TripKhata is a multi-user Next.js application for planning realistic group trips and settling the resulting costs. It combines a collaborative route, presence and activity updates, exact expense splitting, live balances, and a final settlement report.

The interface uses a warm **Travel Journal** design: paper-toned surfaces, editorial typography, fine rules, postcard accents and map-inspired details.

## Requirements covered

### Trip and group management

- Create trips with a name, origin, destination, dates and base currency.
- Invite people using shareable links, six-character join codes or QR codes.
- Record join time and the trip day from which a member starts sharing costs.
- Mark an early departure and stop automatically charging that member after their last trip day.
- Separate Trip Admin and Member permissions.
- Synchronize trip data across open sessions using Server-Sent Events, with focus refresh fallback.

### Route planning

- Store an origin, destination and arbitrary intermediate stops.
- Add, edit, delete, insert and reorder stops.
- Support car/cab, bus, train, flight, bike/two-wheeler and walking between every pair of stops.
- Store arrival and departure times, stay duration, leg duration, leg notes and stop notes.
- Show route pins and route lines on a Leaflet/OpenStreetMap map.

### Expense tracking

- Record title, amount, category, date, payer and split participants.
- Support equal, exact, percentage and shares-based splits.
- Automatically include only members active on the expense date.
- Allow an administrator to deliberately include a member outside their active window.
- Support fixed costs entered ahead of time.
- Use largest-remainder allocation so every split adds up exactly to the stored minor-unit total.

### Balances and final settlement

- Show running paid, consumed and net balances.
- Replay balances on a selected trip day.
- Explain exclusions and individual expense contributions.
- Close a trip to create its final report and lock route and expense edits.
- Display total cost, per-person spend, category chart, day-wise trend and paid-versus-consumed chart.
- Minimize debt settlements using exact subset optimization for up to 18 non-zero balances.
- Fall back to deterministic greedy matching above that limit.

## Interface

The redesigned Travel Journal interface is applied across the application:

- Warm paper and muted natural colors instead of a high-contrast sticker theme.
- Fraunces editorial headings and DM Sans interface text.
- Postcard-style trip summaries, route cards and data panels.
- Soft depth, fine borders and subdued map colors.
- Responsive sidebar and bottom-tab layouts on desktop and mobile.
- Loading, empty and error states for every major flow.
- Accessible labels, focus states, keyboard controls and chart number tables.

Design documentation: [`docs/DESIGN.md`](docs/DESIGN.md).

## Extra features

All extra features are available on the live deployment and documented here:

- Claude-powered ideas for places and local food for each stop.
- Cached AI results and graceful degradation without an API key.
- Leaflet route map with numbered pins.
- Per-leg travel-time estimates.
- UPI IDs, QR codes and UPI deep links.
- Per-person expense and exclusion breakdowns.
- Presence timeline and live presence indicators.
- Activity feed.
- Optional trip budget.
- Multi-currency expenses with ECB/Frankfurter rates and manual fallback.
- CSV export with spreadsheet-formula neutralization.
- Printable final report.
- Installable PWA and offline fallback.
- Percentage and shares splits.
- Ten-second undo for expense deletion.
- Getting-started checklist.
- Version-conflict protection and fractional stop ordering.
- One-click fresh demo trip.
- Guest and optional Google sign-in.
- Trip assistant with deterministic, context-aware suggestions.

## Late-joiner and leaver logic

Trip days are calendar dates in the trip's IANA timezone. A member is active only when:

```text
expense date >= activeFrom
and (activeUntil is null or expense date <= activeUntil)
```

Both `activeFrom` and `activeUntil` are inclusive.

- New members who join mid-trip default to today, within the trip date range.
- Members who join later are excluded automatically from earlier expense dates.
- Members who leave are excluded from expenses after their last active day.
- Their `joinedAt` and `leftAt` timestamps remain available for audit purposes.
- An administrator may explicitly include someone outside their active dates.
- The server rejects non-admin explicit inclusions.

Fixed costs are dated to the trip day for which they apply, rather than the day they were booked.

## Settlement logic

All money is kept as integer minor units in the trip base currency. The ledger computes:

```text
net balance = amount paid - consumed share + recorded settlement effects
```

The settlement engine:

1. Splits each expense deterministically.
2. Checks that balances sum to zero.
3. Removes circular and pairwise offsets.
4. Finds the largest disjoint zero-sum groups.
5. Produces the minimum number of transfers.
6. Uses exact subset search for up to 18 non-zero balances.

Recorded payments happen outside the app. TripKhata generates the transfer plan and records that a payment was made; it does not move money.

## Technology

- Next.js 16 App Router and React 19
- TypeScript
- Tailwind CSS 4
- Auth.js v5
- PostgreSQL with Drizzle ORM
- Zod server-side validation
- Vitest
- Recharts
- Leaflet and OpenStreetMap
- Photon for place lookup
- Frankfurter for exchange rates
- Anthropic Claude for optional stop ideas
- Azure App Service and Neon PostgreSQL

## Local setup

Node.js 22 or newer is required.

```bash
git clone https://github.com/omronte/tripsplit-gdg-hackathon.git
cd tripsplit-gdg-hackathon
npm install

cp .env.example .env.local
npx auth secret
npm run db:migrate
npm run dev
```

Open http://localhost:3000.

The demo is available at http://localhost:3000/demo.

## Environment variables

| Variable                | Required | Purpose                                      |
| ----------------------- | -------- | -------------------------------------------- |
| `DATABASE_URL`          | Yes      | PostgreSQL pooled connection string          |
| `DATABASE_URL_UNPOOLED` | No       | Direct migration connection                  |
| `REALTIME_FANOUT`       | No       | `local` or `postgres` for Server-Sent Events |
| `AUTH_SECRET`           | Yes      | Auth.js session signing secret               |
| `AUTH_GOOGLE_ID`        | No       | Google OAuth client ID                       |
| `AUTH_GOOGLE_SECRET`    | No       | Google OAuth client secret                   |
| `ANTHROPIC_API_KEY`     | No       | Claude stop ideas                            |
| `NEXT_PUBLIC_APP_URL`   | No       | Public application URL                       |

Copy `.env.example` and fill it locally. Never commit real environment values.

## Database and migrations

```bash
npm run db:generate
npm run db:migrate
npm run db:push
npm run db:studio
```

The SQL migrations are stored in [`drizzle/`](drizzle/).

## Quality checks

```bash
npm test
npm run typecheck
npm run lint
npm run build
npm run format:check
npm audit --omit=dev
```

GitHub Actions runs formatting, linting, type checking, tests and the production build in [`.github/workflows/ci.yml`](.github/workflows/ci.yml).

## Deployment

The public deployment is:

**https://tripsplit-gdg.azurewebsites.net**

Azure deployment scripts are in [`scripts/azure/`](scripts/azure/) and infrastructure provisioning is in [`infra/azure/`](infra/azure/).

Deployment configuration is designed for an Azure App Service named `tripsplit-gdg`. Update the provisioned resource name and OAuth redirect settings before deploying to a different Azure account.

The production OAuth URLs are:

- JavaScript origin: `https://tripsplit-gdg.azurewebsites.net`
- Callback URL: `https://tripsplit-gdg.azurewebsites.net/api/auth/callback/google`

The deployment health endpoint is:

**https://tripsplit-gdg.azurewebsites.net/api/health**

## Security

- Server-side membership and role authorization on every trip action.
- Zod validation for submitted fields.
- Parameterized Drizzle queries.
- Optimistic version checks for concurrent edits.
- Fractional indexing for conflict-safe route insertion.
- HTTPS, HSTS and restrictive browser security headers.
- Secrets stored outside source control.

See [`SECURITY.md`](SECURITY.md) for details.

## Project structure

```text
src/
  app/                 Pages and API routes
  components/          Shared and trip interface components
  db/                  Drizzle schema and database client
  lib/                 Money, formatting, validation and assistant logic
  server/              Server actions, auth, realtime and data loaders
drizzle/               PostgreSQL migrations
docs/                  Requirements, design and screenshots
scripts/azure/         Build and deployment scripts
infra/azure/           Azure provisioning
```

## Submission links

- **Live application:** https://tripsplit-gdg.azurewebsites.net
- **Demo:** https://tripsplit-gdg.azurewebsites.net/demo
- **GitHub repository:** https://github.com/omronte/tripsplit-gdg-hackathon

## Third-party services

- OpenStreetMap
- Photon by Komoot
- Frankfurter/European Central Bank
- Anthropic Claude
- Google OAuth
- Neon PostgreSQL

External API failures do not block the core trip, expense, balance or settlement flows.
