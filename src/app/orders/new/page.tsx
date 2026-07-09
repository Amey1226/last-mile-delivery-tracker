"use client";

import { OrderForm } from "@/components/order-form";
import { Shell, useSession } from "@/components/shell";
import { Spinner } from "@/components/ui";

export default function NewOrderPage() {
  const session = useSession(["CUSTOMER"]);
  if (!session) return <Spinner />;

  return (
    <Shell session={session}>
      <h1 className="mb-1 text-xl font-semibold tracking-tight">New order</h1>
      <p className="mb-6 text-sm text-ink-soft">
        The charge is calculated live — you confirm exactly what you see.
      </p>
      <OrderForm />
    </Shell>
  );
}
