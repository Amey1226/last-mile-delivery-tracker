"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Shell, useSession } from "@/components/shell";
import { Button, EmptyState, Spinner, StatusBadge } from "@/components/ui";
import {
  api,
  NEXT_STATUS,
  shortId,
  STATUS_LABEL,
  type Order,
} from "@/lib/client";

export default function AgentPage() {
  const session = useSession(["AGENT"]);
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");

  const load = () => api<Order[]>("/api/orders").then(setOrders).catch(() => setOrders([]));

  useEffect(() => {
    if (session) load();
  }, [session]);

  async function advance(orderId: string, status: string) {
    setBusyId(orderId);
    setError("");
    try {
      await api(`/api/orders/${orderId}/status`, { method: "POST", json: { status } });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update the status");
    } finally {
      setBusyId("");
    }
  }

  if (!session) return <Spinner />;

  const active = orders?.filter((o) => !["DELIVERED", "FAILED"].includes(o.currentStatus)) ?? [];
  const done = orders?.filter((o) => ["DELIVERED", "FAILED"].includes(o.currentStatus)) ?? [];

  return (
    <Shell session={session}>
      <h1 className="mb-6 text-xl font-semibold tracking-tight">My deliveries</h1>
      {error && <p className="mb-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}

      {orders === null ? (
        <Spinner />
      ) : active.length === 0 ? (
        <EmptyState title="No active deliveries" hint="New assignments will appear here." />
      ) : (
        <div className="space-y-4">
          {active.map((o) => (
            <div key={o.id} className="rounded-lg border border-line bg-card p-5">
              <div className="flex flex-wrap items-center gap-3">
                <Link href={`/orders/${o.id}`} className="font-mono font-semibold text-accent-deep underline underline-offset-2">
                  #{shortId(o.id)}
                </Link>
                <StatusBadge status={o.currentStatus} />
                <span className="font-mono text-xs text-ink-soft">
                  {o.paymentType === "COD" ? `collect ₹${o.totalCharge}` : "prepaid"}
                </span>
              </div>
              <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                <p>
                  <span className="eyebrow mr-2">Pickup</span>
                  {o.pickupAddress} — {o.pickupArea.name} {o.pickupArea.pincode}
                </p>
                <p>
                  <span className="eyebrow mr-2">Drop</span>
                  {o.dropAddress} — {o.dropArea.name} {o.dropArea.pincode}
                </p>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                {NEXT_STATUS[o.currentStatus]
                  .filter((s) => s !== "ASSIGNED")
                  .map((s) => (
                    <Button
                      key={s}
                      variant={s === "FAILED" ? "danger" : "primary"}
                      disabled={busyId === o.id}
                      onClick={() => advance(o.id, s)}
                    >
                      Mark {STATUS_LABEL[s].toLowerCase()}
                    </Button>
                  ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {done.length > 0 && (
        <>
          <h2 className="eyebrow mb-3 mt-10">Completed</h2>
          <div className="space-y-2">
            {done.map((o) => (
              <div key={o.id} className="flex items-center gap-3 rounded-md border border-line bg-card px-4 py-2.5 text-sm">
                <Link href={`/orders/${o.id}`} className="font-mono text-accent-deep underline underline-offset-2">
                  #{shortId(o.id)}
                </Link>
                <span className="text-ink-soft">
                  {o.pickupArea.name} → {o.dropArea.name}
                </span>
                <span className="ml-auto">
                  <StatusBadge status={o.currentStatus} />
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </Shell>
  );
}
