import type { RateConfig, RateInput, RateResult } from "./types";

const VOLUMETRIC_DIVISOR = 5000;

function round(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function isPositiveFinite(n: number): boolean {
  return Number.isFinite(n) && n > 0;
}

/**
 * Pure, deterministic charge calculation. All pricing/zone config comes in as
 * data; no I/O. See CLAUDE.md "Domain rules quick reference".
 */
export function calculateCharge(input: RateInput, config: RateConfig): RateResult {
  const { lengthCm, breadthCm, heightCm, actualWeightKg } = input;
  const invalid = [
    ["lengthCm", lengthCm],
    ["breadthCm", breadthCm],
    ["heightCm", heightCm],
    ["actualWeightKg", actualWeightKg],
  ].find(([, v]) => !isPositiveFinite(v as number));
  if (invalid) {
    return {
      ok: false,
      error: {
        code: "INVALID_INPUT",
        message: `${invalid[0]} must be a positive number`,
      },
    };
  }

  // 1. Zone detection via the admin-configured Area→Zone mapping.
  const pickupZone = config.areaZones[input.pickupAreaId];
  if (!pickupZone) {
    return {
      ok: false,
      error: {
        code: "UNMAPPED_PICKUP_AREA",
        message: `Pickup area is not mapped to any zone. Ask an admin to map it.`,
      },
    };
  }
  const dropZone = config.areaZones[input.dropAreaId];
  if (!dropZone) {
    return {
      ok: false,
      error: {
        code: "UNMAPPED_DROP_AREA",
        message: `Drop area is not mapped to any zone. Ask an admin to map it.`,
      },
    };
  }

  // 2–3. Volumetric and chargeable weight.
  const volumetricWeightKg = round((lengthCm * breadthCm * heightCm) / VOLUMETRIC_DIVISOR, 3);
  const chargeableWeightKg = Math.max(actualWeightKg, volumetricWeightKg);

  // 4. Rate type from zone comparison.
  const rateType = pickupZone.id === dropZone.id ? "INTRA" : "INTER";

  // 5. Rate card lookup — admin-configured, never defaulted.
  const card = config.rateCards.find(
    (c) => c.orderType === input.orderType && c.rateType === rateType,
  );
  if (!card) {
    return {
      ok: false,
      error: {
        code: "MISSING_RATE_CARD",
        message: `No rate card configured for ${input.orderType} ${rateType}. Ask an admin to add it.`,
      },
    };
  }

  // 6. Base charge.
  const baseCharge = round(chargeableWeightKg * card.perKgRate + (card.baseRate ?? 0), 2);

  // 7. COD surcharge (admin-configured per order type; missing config is an error).
  let codSurcharge = 0;
  if (input.paymentType === "COD") {
    const surcharge = config.codSurcharges.find((s) => s.orderType === input.orderType);
    if (!surcharge) {
      return {
        ok: false,
        error: {
          code: "MISSING_COD_SURCHARGE",
          message: `No COD surcharge configured for ${input.orderType}. Ask an admin to add it.`,
        },
      };
    }
    codSurcharge = round(surcharge.amount, 2);
  }

  // 8. Total.
  const totalCharge = round(baseCharge + codSurcharge, 2);

  return {
    ok: true,
    breakdown: {
      volumetricWeightKg,
      actualWeightKg,
      chargeableWeightKg,
      pickupZone,
      dropZone,
      rateType,
      appliedRateCard: card,
      baseCharge,
      codSurcharge,
      totalCharge,
    },
  };
}
