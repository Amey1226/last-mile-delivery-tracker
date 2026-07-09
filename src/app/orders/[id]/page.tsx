"use client";

import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Receipt } from "@/components/receipt";
import { Shell, useSession } from "@/components/shell";
import { Timeline } from "@/components/timeline";
import {
  Button,
  Card,
  ErrorNote,
  Eyebrow,
  Input,
  Label,
  Select,
  Spinner,
  StatusBadge,
} from "@/components/ui";
import {
  ALL_STATUSES,
  api,
  dateOnly,
  NEXT_STATUS,
  shortId,
  STATUS_LABEL,
  type AgentRow,
  type Breakdown,
  type Order,
  type OrderStatus,
} from "@/lib/client";

// Earliest selectable reschedule date: tomorrow (computed once per page load).
const MIN_RESCHEDULE_DATE = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);

function breakdownFromOrder(o: Order): Breakdown {
  return {
    volumetricWeightKg: o.volumetricWeightKg,
    actualWeightKg: o.actualWeightKg,
    chargeableWeightKg: o.chargeableWeightKg,
    pickupZone: o.pickupZone,
    dropZone: o.dropZone,
    rateType: o.rateType,
    appliedRateCard: {
      id: "applied",
      orderType: o.orderType,
      rateType: o.rateType,
      // Reconstructed per-kg figure for display; authoritative values are stored.
      perKgRate: Number((o.baseCharge / o.chargeableWeightKg).toFixed(2)),
      baseRate: null,
    },
    baseCharge: o.baseCharge,
    codSurcharge: o.codSurcharge,
    totalCharge: o.totalCharge,
  };
}

export default function OrderDetailPage() {
  const session = useSession();
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState(false);
  const [rescheduleDate, setRescheduleDate] = useState("");
  const [overrideStatus, setOverrideStatus] = useState("");
  const [agents, setAgents] = useState<AgentRow[]>([]);
  const [manualAgentId, setManualAgentId] = useState("");

  const load = useCallback(() => {
    api<Order>(`/api/orders/${params.id}`)
      .then(setOrder)
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load the order"));
  }, [params.id]);

  useEffect(() => {
    if (session) load();
  }, [session, load]);

  useEffect(() => {
    if (session?.role === "ADMIN") {
      api<AgentRow[]>("/api/agents").then(setAgents).catch(() => setAgents([]));
    }
  }, [session]);

  async function act(fn: () => Promise<unknown>) {
    setBusy(true);
    setActionError("");
    try {
      await fn();
      load();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Action failed");
    } finally {
      setBusy(false);
    }
  }

  if (!session) return <Spinner />;
  if (error)
    return (
      <Shell session={session}>
        <ErrorNote>{error}</ErrorNote>
      </Shell>
    );
  if (!order)
    return (
      <Shell session={session}>
        <Spinner />
      </Shell>
    );

  const advance = NEXT_STATUS[order.currentStatus].filter((s) => s !== "ASSIGNED");

  return (
    <Shell session={session}>
      <button onClick={() => router.back()} className="mb-4 text-sm text-ink-soft hover:text-ink">
        ← Back
      </button>

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="font-mono text-xl font-semibold tracking-tight">#{shortId(order.id)}</h1>
        <StatusBadge status={order.currentStatus} />
        {order.rescheduledDate && (
          <span className="text-sm text-ink-soft">
            rescheduled for {dateOnly(order.rescheduledDate)}
          </span>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_minmax(300px,380px)]">
        <div className="space-y-5">
          <Card>
            <Eyebrow>Route</Eyebrow>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="text-sm font-medium">Pickup</p>
                <p className="text-sm text-ink-soft">{order.pickupAddress}</p>
                <p className="font-mono text-xs text-ink-soft">
                  {order.pickupArea.name} · {order.pickupArea.pincode} · {order.pickupZone.code}
                </p>
              </div>
              <div>
                <p className="text-sm font-medium">Drop</p>
                <p className="text-sm text-ink-soft">{order.dropAddress}</p>
                <p className="font-mono text-xs text-ink-soft">
                  {order.dropArea.name} · {order.dropArea.pincode} · {order.dropZone.code}
                </p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1 border-t border-line pt-3 font-mono text-xs text-ink-soft">
              <span>
                {order.lengthCm}×{order.breadthCm}×{order.heightCm} cm
              </span>
              <span>{order.actualWeightKg} kg actual</span>
              <span>{order.orderType}</span>
              <span>{order.paymentType}</span>
              {order.assignedAgent && <span>agent: {order.assignedAgent.user.name}</span>}
              {session.role !== "CUSTOMER" && <span>customer: {order.customer.name}</span>}
            </div>
          </Card>

          <Card>
            <Eyebrow>Tracking timeline</Eyebrow>
            {order.statusHistory && <Timeline history={order.statusHistory} />}
          </Card>

          {session.role === "ADMIN" && order.notifications && order.notifications.length > 0 && (
            <Card>
              <Eyebrow>Notifications sent</Eyebrow>
              <ul className="space-y-1.5">
                {order.notifications.map((n) => (
                  <li key={n.id} className="flex items-baseline gap-2 text-sm">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-ink-soft">
                      {n.channel}·{n.status}
                    </span>
                    <span className="text-ink-soft">{n.message}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        <div className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          <Receipt breakdown={breakdownFromOrder(order)} />
          <ErrorNote>{actionError}</ErrorNote>

          {/* Customer: reschedule a failed delivery */}
          {session.role === "CUSTOMER" && order.currentStatus === "FAILED" && (
            <Card>
              <Eyebrow>Delivery failed</Eyebrow>
              <p className="mb-3 text-sm text-ink-soft">
                Pick a new date and we&apos;ll send a fresh agent.
              </p>
              <Label htmlFor="rescheduleDate">New delivery date</Label>
              <Input
                id="rescheduleDate"
                type="date"
                required
                min={MIN_RESCHEDULE_DATE}
                value={rescheduleDate}
                onChange={(e) => setRescheduleDate(e.target.value)}
              />
              <Button
                className="mt-3 w-full"
                disabled={!rescheduleDate || busy}
                onClick={() =>
                  act(() =>
                    api(`/api/orders/${order.id}/reschedule`, {
                      method: "POST",
                      json: { rescheduledDate: rescheduleDate },
                    }),
                  )
                }
              >
                Reschedule delivery
              </Button>
            </Card>
          )}

          {/* Agent: advance the lifecycle */}
          {session.role === "AGENT" && advance.length > 0 && (
            <Card>
              <Eyebrow>Update status</Eyebrow>
              <div className="flex flex-col gap-2">
                {advance.map((s) => (
                  <Button
                    key={s}
                    variant={s === "FAILED" ? "danger" : "primary"}
                    disabled={busy}
                    onClick={() =>
                      act(() =>
                        api(`/api/orders/${order.id}/status`, {
                          method: "POST",
                          json: { status: s },
                        }),
                      )
                    }
                  >
                    Mark {STATUS_LABEL[s].toLowerCase()}
                  </Button>
                ))}
              </div>
            </Card>
          )}

          {/* Admin: assignment + override */}
          {session.role === "ADMIN" && (
            <Card>
              <Eyebrow>Admin actions</Eyebrow>
              {order.currentStatus === "CREATED" && (
                <div className="mb-4 space-y-2">
                  <Button
                    className="w-full"
                    disabled={busy}
                    onClick={() =>
                      act(() => api(`/api/orders/${order.id}/assign`, { method: "POST", json: {} }))
                    }
                  >
                    Auto-assign nearest agent
                  </Button>
                  <div className="flex gap-2">
                    <Select value={manualAgentId} onChange={(e) => setManualAgentId(e.target.value)}>
                      <option value="">Choose an agent…</option>
                      {agents.map((a) => (
                        <option key={a.id} value={a.id} disabled={a.status !== "AVAILABLE"}>
                          {a.user.name} — {a.currentZone?.code ?? "no zone"} ({a.status.toLowerCase()})
                        </option>
                      ))}
                    </Select>
                    <Button
                      variant="quiet"
                      disabled={!manualAgentId || busy}
                      onClick={() =>
                        act(() =>
                          api(`/api/orders/${order.id}/assign`, {
                            method: "POST",
                            json: { agentId: manualAgentId },
                          }),
                        )
                      }
                    >
                      Assign
                    </Button>
                  </div>
                </div>
              )}
              <Label htmlFor="override">Override status (logged in history)</Label>
              <div className="flex gap-2">
                <Select
                  id="override"
                  value={overrideStatus}
                  onChange={(e) => setOverrideStatus(e.target.value)}
                >
                  <option value="">Choose a status…</option>
                  {ALL_STATUSES.filter((s) => s !== order.currentStatus).map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABEL[s]}
                    </option>
                  ))}
                </Select>
                <Button
                  variant="quiet"
                  disabled={!overrideStatus || busy}
                  onClick={() =>
                    act(() =>
                      api(`/api/orders/${order.id}/status`, {
                        method: "POST",
                        json: { status: overrideStatus as OrderStatus },
                      }),
                    )
                  }
                >
                  Override
                </Button>
              </div>
            </Card>
          )}
        </div>
      </div>
    </Shell>
  );
}
