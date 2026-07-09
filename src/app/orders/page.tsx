"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Shell, useSession } from "@/components/shell";
import { EmptyState, Spinner, StatusBadge } from "@/components/ui";
import { api, dateTime, inr, shortId, type Order } from "@/lib/client";

export default function CustomerOrdersPage() {
  const session = useSession(["CUSTOMER"]);
  const [orders, setOrders] = useState<Order[] | null>(null);

  useEffect(() => {
    if (session) api<Order[]>("/api/orders").then(setOrders).catch(() => setOrders([]));
  }, [session]);

  if (!session) return <Spinner />;

  return (
    <Shell session={session}>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-xl font-semibold tracking-tight">My orders</h1>
        <Link
          href="/orders/new"
          className="rounded-md bg-accent px-3.5 py-2 text-sm font-medium text-white hover:bg-accent-deep"
        >
          New order
        </Link>
      </div>

      {orders === null ? (
        <Spinner />
      ) : orders.length === 0 ? (
        <EmptyState title="No orders yet" hint="Place your first order to see it tracked here." />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-line bg-card">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-left">
                <th className="eyebrow px-4 py-3 font-normal">Order</th>
                <th className="eyebrow px-4 py-3 font-normal">Route</th>
                <th className="eyebrow px-4 py-3 font-normal">Placed</th>
                <th className="eyebrow px-4 py-3 font-normal">Total</th>
                <th className="eyebrow px-4 py-3 font-normal">Status</th>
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
                  <td className="px-4 py-3">
                    {o.pickupArea.name} → {o.dropArea.name}
                    <span className="ml-2 font-mono text-xs text-ink-soft">{o.rateType}</span>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{dateTime(o.createdAt)}</td>
                  <td className="px-4 py-3 font-mono">{inr(o.totalCharge)}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={o.currentStatus} />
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
