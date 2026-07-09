import { prisma } from "../db";
import type { RateConfig } from "./types";

/**
 * Thin DB adapter: loads the admin-configured pricing/zone data and converts
 * Prisma Decimal rows to the plain numbers the pure engine works with.
 */
export async function loadRateConfig(): Promise<RateConfig> {
  const [areas, rateCards, codSurcharges] = await Promise.all([
    prisma.area.findMany({ include: { zone: true } }),
    prisma.rateCard.findMany(),
    prisma.codSurcharge.findMany(),
  ]);

  return {
    areaZones: Object.fromEntries(
      areas.map((a) => [a.id, { id: a.zone.id, name: a.zone.name, code: a.zone.code }]),
    ),
    rateCards: rateCards.map((c) => ({
      id: c.id,
      orderType: c.orderType,
      rateType: c.rateType,
      perKgRate: c.perKgRate.toNumber(),
      baseRate: c.baseRate === null ? null : c.baseRate.toNumber(),
    })),
    codSurcharges: codSurcharges.map((s) => ({
      orderType: s.orderType,
      amount: s.amount.toNumber(),
    })),
  };
}
