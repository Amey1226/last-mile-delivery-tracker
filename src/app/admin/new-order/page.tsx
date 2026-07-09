"use client";

import { useEffect, useState } from "react";
import { OrderForm } from "@/components/order-form";
import { Shell, useSession } from "@/components/shell";
import { Spinner } from "@/components/ui";
import { api } from "@/lib/client";

interface CustomerOption {
  id: string;
  name: string;
  email: string;
}

export default function AdminNewOrderPage() {
  const session = useSession(["ADMIN"]);
  const [customers, setCustomers] = useState<CustomerOption[] | null>(null);

  useEffect(() => {
    if (session) {
      api<CustomerOption[]>("/api/customers").then(setCustomers).catch(() => setCustomers([]));
    }
  }, [session]);

  if (!session || customers === null) return <Spinner />;

  return (
    <Shell session={session}>
      <h1 className="mb-1 text-xl font-semibold tracking-tight">New order for a customer</h1>
      <p className="mb-6 text-sm text-ink-soft">
        Placed on the customer&apos;s behalf — they get the notifications as usual.
      </p>
      <OrderForm customers={customers} />
    </Shell>
  );
}
