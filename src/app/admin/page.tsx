"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Shell, useSession } from "@/components/shell";
import { Button, EmptyState, Select, Spinner, StatusBadge } from "@/components/ui";
import {
  ALL_STATUSES,
  api,
  dateTime,
  inr,
  shortId,
  STATUS_LABEL,
  type AgentRow,
  type Order,
  type ZoneRef,
} from "@/lib/client";

export default function AdminOrdersPage() {
  const session = useSession(["ADMIN"]);
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [zones, setZones] = useState<ZoneRef[]>([]);
  const [agents, setAgents] = useState<AgentRow[]>([]);
  const [filters, setFilters] = useState({ status: "", zoneId: "", agentId: "" });
  const [busyId, setBusyId] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(() => {
    const qs = new URLSearchParams(
      Object.entries(filters).filter(([, v]) => v !== ""),
    ).toString();
    api<Order[]>(`/api/orders${qs ? `?${qs}` : ""}`)
      .then(setOrders)
      .catch(() => setOrders([]));
  }, [filters]);

  useEffect(() => {
    if (session) {
      load();
      api<ZoneRef[]>("/api/zones").then(setZones).catch(() => {});
      api<AgentRow[]>("/api/agents").then(setAgents).catch(() => {});
    }
  }, [session, load]);

  async function autoAssign(orderId: string) {
    setBusyId(orderId);
    setNotice("");
    try {
      const r = await api<{ assigned: boolean; reason?: string }>(
        `/api/orders/${orderId}/assign`,
        { method: "POST", json: {} },
      );
      if (!r.assigned) setNotice(r.reason ?? "No available agent");
      load();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Assignment failed");
    } finally {
      setBusyId("");
    }
  }

  if (!session) return <Spinner />;

  const setFilter = (key: keyof typeof filters) => (e: React.ChangeEvent<HTMLSelectElement>) =>
    setFilters((f) => ({ ...f, [key]: e.target.value }));

  return (
    <Shell session={session}>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold tracking-tight">All orders</h1>
        <div className="ml-auto flex flex-wrap gap-2">
          <div className="w-44">
            <Select value={filters.status} onChange={setFilter("status")} aria-label="Filter by status">
              <option value="">All statuses</option>
              {ALL_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </Select>
          </div>
          <div className="w-40">
            <Select value={filters.zoneId} onChange={setFilter("zoneId")} aria-label="Filter by zone">
              <option value="">All zones</option>
              {zones.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="w-40">
            <Select value={filters.agentId} onChange={setFilter("agentId")} aria-label="Filter by agent">
              <option value="">All agents</option>
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.user.name}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </div>

      {notice && (
        <p className="mb-4 rounded-md border border-line bg-accent-soft px-3 py-2 text-sm text-accent-deep">
          {notice}
        </p>
      )}

      {orders === null ? (
        <Spinner />
      ) : orders.length === 0 ? (
        <EmptyState title="No orders match" hint="Loosen the filters or create an order." />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-line bg-card">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-left">
                <th className="eyebrow px-4 py-3 font-normal">Order</th>
                <th className="eyebrow px-4 py-3 font-normal">Customer</th>
                <th className="eyebrow px-4 py-3 font-normal">Route</th>
                <th className="eyebrow px-4 py-3 font-normal">Total</th>
                <th className="eyebrow px-4 py-3 font-normal">Agent</th>
                <th className="eyebrow px-4 py-3 font-normal">Status</th>
                <th className="eyebrow px-4 py-3 font-normal">Placed</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id} className="border-b border-line last:border-0 hover:bg-paper">
                  <td className="px-4 py-3">
                    <Link href={`/orders/${o.id}`} className="font-mono text-accent-deep underline underline-offset-2">
                      {shortId(o.id)}
                    </Link>
                  </td>
                  <td className="px-4 py-3">{o.customer.name}</td>
                  <td className="px-4 py-3">
                    <span className="font-mono text-xs">
                      {o.pickupZone.code}→{o.dropZone.code}
                    </span>{" "}
                    {o.pickupArea.name} → {o.dropArea.name}
                  </td>
                  <td className="px-4 py-3 font-mono">{inr(o.totalCharge)}</td>
                  <td className="px-4 py-3">{o.assignedAgent?.user.name ?? <span className="text-ink-soft">—</span>}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={o.currentStatus} />
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{dateTime(o.createdAt)}</td>
                  <td className="px-4 py-3 text-right">
                    {o.currentStatus === "CREATED" && (
                      <Button
                        variant="quiet"
                        disabled={busyId === o.id}
                        onClick={() => autoAssign(o.id)}
                      >
                        Auto-assign
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Shell>
  );
}
