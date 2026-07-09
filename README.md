# Dispatch — Last-Mile Delivery Tracker

**Live demo:** https://last-mile-delivery-tracker-rho.vercel.app
**Source:** https://github.com/Amey1226/last-mile-delivery-tracker

A full-stack delivery management platform. Customers and admins create orders with
auto-calculated charges, delivery agents are assigned intelligently (zone-first,
distance tie-breaks), and customers are notified at every step. Failed deliveries
can be rescheduled and re-enter the pipeline with a fresh agent.

**Stack:** Next.js 16 (App Router) · TypeScript · PostgreSQL (Neon) · Prisma 7 ·
Tailwind CSS 4 · Vitest · custom JWT auth (`jose` + `bcryptjs`) · zod validation.

---

## Quick start

```bash
git clone <this-repo> && cd <repo>
npm install                 # also runs `prisma generate` (postinstall)
cp .env.example .env        # then fill in the values (see below)
npm run db:migrate          # apply migrations (includes the append-only trigger)
npm run db:seed             # admin, customers, agents, zones, rate cards
npm run dev                 # http://localhost:3000
```

### Demo logins (from the seed)

| Role | Email | Password |
|---|---|---|
| Admin | `admin@delivery.test` | `Admin@123` |
| Customer | `aarav@example.com`, `priya@example.com` | `Customer@123` |
| Agent (North, available) | `ravi.agent@delivery.test` | `Agent@123` |
| Agent (South, available) | `sana.agent@delivery.test` | `Agent@123` |
| Agent (West, offline) | `vikram.agent@delivery.test` | `Agent@123` |

### Environment variables (`.env.example`)

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | yes | Postgres connection string (Neon works out of the box) |
| `DIRECT_URL` | no | Non-pooled URL for migrations; falls back to `DATABASE_URL` |
| `JWT_SECRET` | yes | Long random string for signing session tokens |
| `RESEND_API_KEY`, `EMAIL_FROM` | no | Real email sending; without it, emails are logged |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` | no | Real SMS; without them, SMS are logged |

With no notification keys set, every notification is still recorded in the
`Notification` table with status `LOGGED` and printed to the server console —
nothing fails.

### Tests

```bash
npm test        # 65 unit tests: rate engine, status machine, assignment, JWT, messages
```

---

## Rate calculation

Implemented as a **pure function** — `calculateCharge(input, config)` in
`src/lib/rate-engine/calculate.ts`. All pricing config (area→zone map, rate cards,
COD surcharges) is passed in as data, loaded from the DB by a thin adapter. Nothing
is hardcoded; every value is admin-editable.

1. **Zone detection** — pickup/drop areas resolve to zones via the admin-managed
   `Area → Zone` mapping. Unmapped area → `UNMAPPED_PICKUP_AREA` / `UNMAPPED_DROP_AREA` (422).
2. **Volumetric weight** = (L × B × H in cm) / 5000, in kg.
3. **Chargeable weight** = max(actual, volumetric).
4. **Rate type** = `INTRA` if both zones match, else `INTER`.
5. **Rate card lookup** by (orderType, rateType) — one of 4 cards. Missing card →
   `MISSING_RATE_CARD` (422).
6. **Base charge** = chargeableWeight × perKgRate (+ card's optional baseRate).
7. **COD surcharge** — only for COD, per order type, admin-configured. Missing
   config → `MISSING_COD_SURCHARGE` (422).
8. **Total** = base + surcharge (money rounded to 2 decimals at the end).

### Worked example (seed data)

Package 40×30×20 cm, actual weight 3 kg, **B2C**, **COD**, Connaught Place
(NORTH) → Koramangala (SOUTH):

```
volumetric  = 40 × 30 × 20 / 5000        = 4.8 kg
chargeable  = max(3, 4.8)                = 4.8 kg
rate type   = NORTH ≠ SOUTH              = INTER
rate card   = B2C + INTER                = ₹50/kg (no base rate)
base charge = 4.8 × 50                   = ₹240.00
COD (B2C)                                = ₹25.00
total                                    = ₹265.00
```

The customer sees this exact breakdown (via `POST /api/orders/quote`) and confirms
**before** the order is created. On creation the server recomputes everything —
the client's quote is never trusted.

---

## Data model (Prisma, `prisma/schema.prisma`)

| Model | Purpose |
|---|---|
| `User` | name, email, bcrypt hash, role (`CUSTOMER`/`AGENT`/`ADMIN`), phone |
| `Zone` / `Area` | admin-managed pincode→zone mapping (this *is* zone detection) |
| `RateCard` | unique per (orderType, rateType) — exactly 4; perKgRate + optional baseRate |
| `CodSurcharge` | one per orderType |
| `Agent` | user link, current zone, optional lat/lng, `AVAILABLE`/`BUSY`/`OFFLINE` |
| `Order` | addresses, areas, dimensions, weights, computed charge snapshot, status, agent, rescheduledDate |
| `OrderStatusHistory` | **append-only** audit log: status, actor, role, note, timestamp |
| `Notification` | every email/SMS attempt: channel, message, `SENT`/`FAILED`/`LOGGED` |

`OrderStatusHistory` immutability is enforced at the database level: a Postgres
trigger (in the initial migration) raises an exception on any `UPDATE` or `DELETE`.

### Order lifecycle

```
CREATED → ASSIGNED → PICKED_UP → IN_TRANSIT → OUT_FOR_DELIVERY → DELIVERED
                                                              ↘  FAILED → (reschedule) → CREATED …
```

Agents may only advance along this chain (enforced server-side). Admins can
override to any status; overrides are history-logged with `actorRole: ADMIN`.
Every transition appends a history row and notifies the customer (email + SMS).

---

## API

All routes return `{ "data": ... }` on success and
`{ "error": { "code", "message" } }` on failure. Auth is an httpOnly session
cookie set by login/register. Roles in **bold** are enforced server-side on every route.

### Auth

| Method & path | Who | Body |
|---|---|---|
| `POST /api/auth/register` | public | `{ name, email, password, phone? }` — always creates a CUSTOMER |
| `POST /api/auth/login` | public | `{ email, password }` |
| `POST /api/auth/logout` | any | — |
| `GET /api/auth/me` | any | — |

### Orders

| Method & path | Who | Notes |
|---|---|---|
| `POST /api/orders/quote` | **customer, admin** | full charge breakdown, nothing persisted |
| `POST /api/orders` | **customer, admin** | creates order; admin must pass `customerId` |
| `GET /api/orders` | **any** | customer → own; agent → assigned; admin → all + `?status=&zoneId=&agentId=&customerId=` |
| `GET /api/orders/:id` | **owner / assigned agent / admin** | includes full history + notifications |
| `POST /api/orders/:id/status` | **agent (own, legal move), admin (override)** | `{ status, note? }` |
| `POST /api/orders/:id/assign` | **admin** | `{ agentId? }` — omit for auto-assign |
| `POST /api/orders/:id/reschedule` | **owner, admin** | `{ rescheduledDate }`, only when FAILED |

### Configuration (admin)

| Method & path | Notes |
|---|---|
| `GET/POST /api/zones`, `PATCH /api/zones/:id` | zone management |
| `GET /api/areas` (any logged-in), `POST /api/areas`, `PATCH /api/areas/:id` | pincode→zone mapping |
| `GET/PUT /api/rate-cards` | PUT upserts by (orderType, rateType) |
| `GET/PUT /api/cod-surcharges` | PUT upserts by orderType |
| `GET /api/agents` | roster with zone + availability |
| `GET /api/customers` | for create-on-behalf |

### Sample: quote

```http
POST /api/orders/quote
Content-Type: application/json
Cookie: session=…

{
  "pickupAddress": "12 Block A, Connaught Place, Delhi",
  "pickupAreaId": "<areaId>",
  "dropAddress": "5th Cross, Koramangala, Bengaluru",
  "dropAreaId": "<areaId>",
  "lengthCm": 40, "breadthCm": 30, "heightCm": 20,
  "actualWeightKg": 3,
  "orderType": "B2C",
  "paymentType": "COD"
}
```

```json
{
  "data": {
    "volumetricWeightKg": 4.8,
    "actualWeightKg": 3,
    "chargeableWeightKg": 4.8,
    "pickupZone": { "id": "…", "name": "North Zone", "code": "NORTH" },
    "dropZone": { "id": "…", "name": "South Zone", "code": "SOUTH" },
    "rateType": "INTER",
    "appliedRateCard": { "orderType": "B2C", "rateType": "INTER", "perKgRate": 50, "baseRate": null },
    "baseCharge": 240,
    "codSurcharge": 25,
    "totalCharge": 265
  }
}
```

### Sample: error

```json
{ "error": { "code": "UNMAPPED_PICKUP_AREA", "message": "Pickup area is not mapped to any zone. Ask an admin to map it." } }
```

Common codes: `VALIDATION_ERROR` (400), `UNAUTHENTICATED` (401), `FORBIDDEN` (403),
`ORDER_NOT_FOUND`/`AGENT_NOT_FOUND` (404), `SAME_STATUS`/`INVALID_TRANSITION`/
`AGENT_UNAVAILABLE`/`NOT_ASSIGNABLE`/`NOT_FAILED`/`DUPLICATE` (409),
`UNMAPPED_*`/`MISSING_RATE_CARD`/`MISSING_COD_SURCHARGE` (422).

---

## Deploying (Vercel + Neon)

1. **Database** — create a free [Neon](https://neon.tech) project; copy the
   connection string.
2. **Apply schema + seed** (from your machine, pointed at the prod DB):
   ```bash
   DATABASE_URL="<neon-url>" npx prisma migrate deploy
   DATABASE_URL="<neon-url>" npm run db:seed
   ```
3. **Vercel** — import the repo at [vercel.com/new](https://vercel.com/new). The
   defaults work (`npm install` runs `prisma generate` via postinstall; build is
   `next build`). Set the environment variables:
   - `DATABASE_URL` — the Neon connection string
   - `JWT_SECRET` — a long random string
   - optionally `RESEND_API_KEY`, `EMAIL_FROM`, `TWILIO_*` for real notifications
4. **Deploy.** The hosted URL serves both the app and the API.

No `vercel.json` is needed — the project is a standard Next.js app.

---

## Project structure

```
prisma/                  schema, migrations (incl. append-only trigger), seed
src/lib/
  rate-engine/           pure charge calculation + DB config loader
  status-machine.ts      legal lifecycle transitions
  assignment/            pure agent selection + DB assignment orchestration
  notifications/         provider interface: Resend | Twilio | console fallback
  orders.ts              transitionOrder(): the single status-change write path
  auth/                  JWT tokens, session cookie, requireAuth(...roles)
src/app/api/             REST routes (zod-validated, role-guarded)
src/app/                 role-aware UI (customer / agent / admin)
tests/                   65 Vitest unit tests
```

See `SYSTEM_DESIGN.md` for the design write-up.
