"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { api, type AreaRef, type Breakdown, type Order } from "@/lib/client";
import { Receipt } from "./receipt";
import { Button, Card, ErrorNote, Eyebrow, Input, Label, Select } from "./ui";

interface CustomerOption {
  id: string;
  name: string;
  email: string;
}

/**
 * Create-order form shared by customers and admins (admin picks the customer).
 * Debounce-quotes as the shipment fields change so the charge breakdown is
 * always visible before the order is confirmed.
 */
export function OrderForm({ customers }: { customers?: CustomerOption[] }) {
  const router = useRouter();
  const [areas, setAreas] = useState<AreaRef[]>([]);
  const [form, setForm] = useState({
    customerId: "",
    pickupAddress: "",
    pickupAreaId: "",
    dropAddress: "",
    dropAreaId: "",
    lengthCm: "",
    breadthCm: "",
    heightCm: "",
    actualWeightKg: "",
    orderType: "B2C",
    paymentType: "PREPAID",
  });
  const [quote, setQuote] = useState<Breakdown | null>(null);
  const [quoteError, setQuoteError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [busy, setBusy] = useState(false);
  const quoteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    api<AreaRef[]>("/api/areas").then(setAreas).catch(() => setAreas([]));
  }, []);

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const quotable = useMemo(() => {
    const dims = [form.lengthCm, form.breadthCm, form.heightCm, form.actualWeightKg];
    return (
      form.pickupAreaId &&
      form.dropAreaId &&
      dims.every((d) => Number(d) > 0)
    );
  }, [form]);

  const quoteBody = useMemo(
    () => ({
      pickupAddress: form.pickupAddress || "(pending)",
      pickupAreaId: form.pickupAreaId,
      dropAddress: form.dropAddress || "(pending)",
      dropAreaId: form.dropAreaId,
      lengthCm: Number(form.lengthCm),
      breadthCm: Number(form.breadthCm),
      heightCm: Number(form.heightCm),
      actualWeightKg: Number(form.actualWeightKg),
      orderType: form.orderType,
      paymentType: form.paymentType,
    }),
    [form],
  );

  // Live quote, debounced 400ms behind typing.
  useEffect(() => {
    if (quoteTimer.current) clearTimeout(quoteTimer.current);
    quoteTimer.current = setTimeout(() => {
      if (!quotable) {
        setQuote(null);
        setQuoteError("");
        return;
      }
      api<Breakdown>("/api/orders/quote", { method: "POST", json: quoteBody })
        .then((b) => {
          setQuote(b);
          setQuoteError("");
        })
        .catch((e) => {
          setQuote(null);
          setQuoteError(e instanceof Error ? e.message : "Could not calculate the charge");
        });
    }, quotable ? 400 : 0);
    return () => {
      if (quoteTimer.current) clearTimeout(quoteTimer.current);
    };
  }, [quotable, quoteBody]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setSubmitError("");
    try {
      const result = await api<{ order: Order }>("/api/orders", {
        method: "POST",
        json: {
          ...quoteBody,
          pickupAddress: form.pickupAddress,
          dropAddress: form.dropAddress,
          ...(customers ? { customerId: form.customerId } : {}),
        },
      });
      router.push(`/orders/${result.order.id}`);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Could not create the order");
      setBusy(false);
    }
  }

  const areaOptions = areas.map((a) => (
    <option key={a.id} value={a.id}>
      {a.name} — {a.pincode} ({a.zone?.code})
    </option>
  ));

  return (
    <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[1fr_minmax(300px,380px)]">
      <div className="space-y-5">
        {customers && (
          <Card>
            <Eyebrow>Customer</Eyebrow>
            <Label htmlFor="customer">Place this order for</Label>
            <Select id="customer" required value={form.customerId} onChange={set("customerId")}>
              <option value="">Choose a customer…</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.email})
                </option>
              ))}
            </Select>
          </Card>
        )}

        <Card>
          <Eyebrow>Pickup</Eyebrow>
          <div className="space-y-3">
            <div>
              <Label htmlFor="pickupAddress">Pickup address</Label>
              <Input
                id="pickupAddress"
                required
                minLength={5}
                placeholder="Flat, street, landmark"
                value={form.pickupAddress}
                onChange={set("pickupAddress")}
              />
            </div>
            <div>
              <Label htmlFor="pickupArea">Pickup area</Label>
              <Select id="pickupArea" required value={form.pickupAreaId} onChange={set("pickupAreaId")}>
                <option value="">Choose an area…</option>
                {areaOptions}
              </Select>
            </div>
          </div>
        </Card>

        <Card>
          <Eyebrow>Drop</Eyebrow>
          <div className="space-y-3">
            <div>
              <Label htmlFor="dropAddress">Drop address</Label>
              <Input
                id="dropAddress"
                required
                minLength={5}
                placeholder="Flat, street, landmark"
                value={form.dropAddress}
                onChange={set("dropAddress")}
              />
            </div>
            <div>
              <Label htmlFor="dropArea">Drop area</Label>
              <Select id="dropArea" required value={form.dropAreaId} onChange={set("dropAreaId")}>
                <option value="">Choose an area…</option>
                {areaOptions}
              </Select>
            </div>
          </div>
        </Card>

        <Card>
          <Eyebrow>Package</Eyebrow>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(
              [
                ["lengthCm", "Length (cm)"],
                ["breadthCm", "Breadth (cm)"],
                ["heightCm", "Height (cm)"],
                ["actualWeightKg", "Weight (kg)"],
              ] as const
            ).map(([key, label]) => (
              <div key={key}>
                <Label htmlFor={key}>{label}</Label>
                <Input
                  id={key}
                  required
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={form[key]}
                  onChange={set(key)}
                />
              </div>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="orderType">Order type</Label>
              <Select id="orderType" value={form.orderType} onChange={set("orderType")}>
                <option value="B2C">B2C — personal</option>
                <option value="B2B">B2B — business</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="paymentType">Payment</Label>
              <Select id="paymentType" value={form.paymentType} onChange={set("paymentType")}>
                <option value="PREPAID">Prepaid</option>
                <option value="COD">Cash on delivery</option>
              </Select>
            </div>
          </div>
        </Card>
      </div>

      <div className="space-y-4 lg:sticky lg:top-6 lg:self-start">
        {quote ? (
          <Receipt breakdown={quote} />
        ) : (
          <div className="rounded-lg border border-dashed border-line bg-card px-5 py-10 text-center text-sm text-ink-soft">
            {quoteError || "Fill in areas, dimensions and weight to see the charge before you confirm."}
          </div>
        )}
        <ErrorNote>{submitError}</ErrorNote>
        <Button type="submit" disabled={!quote || busy} className="w-full">
          {busy ? "Placing order…" : quote ? `Confirm order` : "Complete the form to continue"}
        </Button>
      </div>
    </form>
  );
}
