# System Design

## Rate calculation engine

The engine is a pure function: `calculateCharge(input, config) → RateResult`
(`src/lib/rate-engine/calculate.ts`). Every piece of pricing configuration —
the area→zone map, the four rate cards, the COD surcharges — arrives as plain
data in `config`, loaded from Postgres by a thin adapter (`loader.ts`). The
function touches no I/O, which makes it deterministic and trivially
unit-testable: the 21 tests cover intra/inter routing, B2B/B2C card selection,
volumetric-vs-actual weight, COD vs prepaid, rounding, and every failure mode.

The pipeline follows the spec exactly: volumetric weight = L×B×H/5000;
chargeable weight = max(actual, volumetric); rate type = INTRA when the zones
match, else INTER; the card is looked up by (orderType, rateType);
baseCharge = chargeableWeight × perKgRate + optional baseRate; COD adds the
per-order-type surcharge. Failures are typed, never defaulted — an unmapped
area or missing rate card returns a specific error code with an
admin-actionable message, because silently guessing a price is worse than
refusing.

Two properties matter for correctness. First, the server recomputes the charge
at order creation; the quote the customer confirmed is display-only and never
trusted. Second, the computed snapshot (weights, zones, rate type, charges) is
denormalized onto the Order row, so later rate-card edits can't rewrite the
history of what a customer was actually charged.

## Zone detection

There is no hardcoded geography. Admins maintain `Zone` rows and map `Area`
rows (name + unique pincode) to them; that mapping *is* the detection
mechanism. An order references pickup and drop areas; the engine resolves each
to its zone through the mapping and compares. New coverage is purely a data
operation — add a zone, map pincodes to it — with no code changes, and the
admin UI exposes exactly that.

## Auto-assignment

Selection is again a pure, tested function (`selectAgent`). Candidates are
filtered to `AVAILABLE`, then ranked by a three-part key: (1) pickup-zone
match first — zone proximity is the primary signal; (2) within a tier, the
agent who already failed this order ranks last, so reschedules prefer a fresh
agent without ever leaving the order stuck when only that agent is free;
(3) haversine distance to the pickup breaks remaining ties when coordinates
exist. No in-zone agent → nearest available agent overall. No available agent
at all → the order stays `CREATED` and unassigned with an explicit
"retry later" response, and admins can retry any time.

Assignment is race-safe: inside the transaction the agent is claimed with a
conditional update (`status = AVAILABLE → BUSY`); if a concurrent assignment
got there first, the claim affects zero rows and the request fails with 409
rather than double-booking. Terminal statuses (`DELIVERED`, `FAILED`) release
the agent back to `AVAILABLE` in the same transaction as the status change.

## Order lifecycle and immutable history

All status changes flow through one function, `transitionOrder()`. In a single
transaction it validates the move (agents are held to the legal chain
CREATED → ASSIGNED → PICKED_UP → IN_TRANSIT → OUT_FOR_DELIVERY →
DELIVERED | FAILED; admin overrides bypass validation but are still recorded),
updates the order, appends an `OrderStatusHistory` row (status, actor, role,
note, timestamp), and handles agent claim/release. Only after commit does it
notify the customer, so a notification failure can never corrupt state.

Append-only isn't a convention here — it's a database guarantee. The initial
migration installs a statement-level Postgres trigger that raises an exception
on any `UPDATE` or `DELETE` against the history table, so even raw SQL cannot
rewrite the audit trail.

Notifications go through a small provider interface (email: Resend, SMS:
Twilio, both plain `fetch`). When keys are absent the console fallback logs
the message instead, and every attempt — sent, failed, or logged — is recorded
as a `Notification` row, so the timeline of customer communication survives
regardless of configuration.

## Failed-delivery handling

When an agent marks `OUT_FOR_DELIVERY → FAILED`, the terminal transition frees
the agent and notifies the customer, whose order page now offers a reschedule
date picker (future dates only; only the owning customer or an admin may use
it, and only while the order is `FAILED`). Rescheduling performs the one
sanctioned re-entry into the pipeline: an override transition `FAILED →
CREATED` with the new date stored and a history note, followed by an automatic
reassignment that passes the failed agent as "previous" so a fresh agent is
preferred. Both steps append history rows, so the full story — failure,
reschedule, reassignment — reads top-to-bottom in the customer's timeline. If
nobody is available, the order remains cleanly unassigned and retryable rather
than half-processed.
