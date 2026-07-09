@AGENTS.md

# Last-Mile Delivery Tracker

Full-stack delivery management platform: customers/admins create orders with an
auto-calculated charge, delivery agents are assigned (manually or auto), and
customers are notified at every status change. Failed deliveries can be
rescheduled by the customer and re-enter the pipeline.

**Primary quality bar:** correctness of the rate calculation engine, clean data
modeling, and an immutable (append-only) order status history.

## Stack

- Next.js 16 (App Router) + TypeScript — frontend and API routes in one codebase.
- PostgreSQL (Neon cloud) + Prisma 7 ORM.
- Auth: custom JWT (`jose`) in an httpOnly cookie; passwords hashed with `bcryptjs`.
- Validation: `zod` on every API input.
- Tests: Vitest (`npm test`).
- Deploy target: Vercel (app) + Neon (Postgres).

## Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Start dev server (http://localhost:3000) |
| `npm test` | Run Vitest suite (rate engine, status machine) |
| `npm run db:migrate` | Create/apply Prisma migrations (dev) |
| `npm run db:deploy` | Apply migrations (prod/CI) |
| `npm run db:seed` | Seed admin, customers, agents, zones/areas, rate cards, COD surcharges |
| `npm run db:studio` | Prisma Studio DB browser |
| `npm run build` | Production build (must pass before any deploy) |

## Architecture map

```
prisma/                  schema.prisma, migrations/, seed.ts
src/lib/
  db.ts                  Prisma client singleton
  auth.ts                JWT sign/verify, requireAuth(...roles) route guard
  rate-engine/           PURE charge calculation module + DB config loader
  status-machine.ts      valid status transitions (agent) vs admin override
  assignment.ts          auto-assignment (zone match → haversine → fallback)
  notifications/         NotificationService interface: resend | twilio | console fallback
src/app/api/             REST routes: auth/, orders/, zones/, areas/, rate-cards/,
                         cod-surcharges/, agents/, admin/
src/app/                 role-aware UI: (auth)/, customer/, agent/, admin/
tests/                   unit tests
```

## Non-negotiable conventions

1. **`OrderStatusHistory` is append-only.** Never write UPDATE/DELETE code paths
   for it; a Postgres trigger in the migration rejects them at the DB level too.
   Every status change (including creation and admin overrides) inserts a row.
2. **No hardcoded business values.** Rates, COD surcharges, and area→zone
   mappings always come from the DB (admin-editable). Missing rate card or
   unmapped area is a typed, user-visible error — never a silent default.
3. **Rate engine stays pure.** `calculateCharge(input, config)` takes all config
   as data and touches no I/O; the Prisma-backed loader is a separate thin
   adapter. This keeps it deterministic and unit-testable.
4. **Every API route enforces role authorization** via `requireAuth(...roles)` —
   never rely on UI-only checks. Roles: `customer`, `agent`, `admin`.
5. **Every input is zod-validated.** Consistent JSON shapes:
   success `{ data: ... }`, error `{ error: { code, message } }`.
6. **Order charges are computed server-side at creation time** (never trusted
   from the client) and denormalized onto the Order row, with the full breakdown
   returned to the customer for confirmation *before* creation (quote endpoint).
7. Money/weight columns use Prisma `Decimal`; round charges to 2 decimals only
   at the final step.

## Domain rules quick reference

- Volumetric weight = (L×B×H in cm) / 5000, in kg. Chargeable = max(actual, volumetric).
- Rate type: INTRA if pickup zone == drop zone (via Area→Zone mapping), else INTER.
- Rate card key: (orderType B2B|B2C, rateType INTRA|INTER) — 4 cards total.
- totalCharge = chargeableWeight × perKgRate (+ optional baseRate) + COD surcharge (COD only).
- Status flow (agents): CREATED → ASSIGNED → PICKED_UP → IN_TRANSIT →
  OUT_FOR_DELIVERY → DELIVERED | FAILED. Admin may override to any status (logged).
- Assignment: agent BUSY on assign; AVAILABLE again on DELIVERED/FAILED. No agent
  available → order stays unassigned, retry allowed.
- FAILED → customer notified → customer sets rescheduledDate → auto-reassign fresh
  agent → history logs everything.

## Build phases (checkpoint with user after each)

- [x] Phase 0: scaffold, CLAUDE.md, .env.example, git init
- [x] Phase 1: Prisma schema + migration (incl. append-only trigger) + seed
- [x] Phase 2: rate engine (pure) + unit tests
- [x] Phase 3: auth + role guard
- [ ] Phase 4: orders, lifecycle, history, notifications
- [ ] Phase 5: assignment + failed/reschedule flow
- [ ] Phase 6: frontend (customer/agent/admin)
- [ ] Phase 7: README, SYSTEM_DESIGN.md, deploy-ready
