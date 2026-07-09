"use client";

import type { Breakdown } from "@/lib/client";
import { inr } from "@/lib/client";

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div
      className={`flex items-baseline justify-between gap-4 py-1 ${
        strong ? "text-base font-semibold" : "text-sm"
      }`}
    >
      <span className={strong ? "" : "text-ink-soft"}>{label}</span>
      <span className="font-mono">{value}</span>
    </div>
  );
}

/** Charge breakdown rendered like the waybill the customer confirms against. */
export function Receipt({ breakdown }: { breakdown: Breakdown }) {
  const card = breakdown.appliedRateCard;
  return (
    <div className="rounded-lg border border-line bg-card p-5">
      <p className="eyebrow">Charge breakdown</p>
      <Row label="Volumetric weight (L×B×H ÷ 5000)" value={`${breakdown.volumetricWeightKg} kg`} />
      <Row label="Actual weight" value={`${breakdown.actualWeightKg} kg`} />
      <Row label="Chargeable weight (higher of the two)" value={`${breakdown.chargeableWeightKg} kg`} />
      <Row
        label="Route"
        value={`${breakdown.pickupZone.code} → ${breakdown.dropZone.code} (${breakdown.rateType})`}
      />
      <Row
        label={`Rate card ${card.orderType} ${card.rateType}`}
        value={`${inr(card.perKgRate)}/kg${card.baseRate ? ` + ${inr(card.baseRate)} base` : ""}`}
      />
      <div className="my-2 border-t border-dashed border-line" />
      <Row label="Base charge" value={inr(breakdown.baseCharge)} />
      <Row label="COD surcharge" value={inr(breakdown.codSurcharge)} />
      <div className="my-2 border-t border-dashed border-line" />
      <Row label="Total" value={inr(breakdown.totalCharge)} strong />
    </div>
  );
}
