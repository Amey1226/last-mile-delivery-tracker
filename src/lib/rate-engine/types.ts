// Pure data types for the rate engine. The engine never touches the DB —
// Prisma rows are converted to these plain types by the loader (loader.ts).

export type OrderType = "B2B" | "B2C";
export type RateType = "INTRA" | "INTER";
export type PaymentType = "PREPAID" | "COD";

export interface ZoneInfo {
  id: string;
  name: string;
  code: string;
}

export interface RateCardInfo {
  id: string;
  orderType: OrderType;
  rateType: RateType;
  perKgRate: number;
  baseRate: number | null;
}

export interface CodSurchargeInfo {
  orderType: OrderType;
  amount: number;
}

/** Admin-configured pricing/zone data the engine computes against. */
export interface RateConfig {
  /** areaId → zone, from the admin-managed Area→Zone mapping. */
  areaZones: Record<string, ZoneInfo>;
  rateCards: RateCardInfo[];
  codSurcharges: CodSurchargeInfo[];
}

export interface RateInput {
  pickupAreaId: string;
  dropAreaId: string;
  lengthCm: number;
  breadthCm: number;
  heightCm: number;
  actualWeightKg: number;
  orderType: OrderType;
  paymentType: PaymentType;
}

/** Full breakdown shown to the customer before order confirmation. */
export interface ChargeBreakdown {
  volumetricWeightKg: number;
  actualWeightKg: number;
  chargeableWeightKg: number;
  pickupZone: ZoneInfo;
  dropZone: ZoneInfo;
  rateType: RateType;
  appliedRateCard: RateCardInfo;
  baseCharge: number;
  codSurcharge: number;
  totalCharge: number;
}

export type RateErrorCode =
  | "UNMAPPED_PICKUP_AREA"
  | "UNMAPPED_DROP_AREA"
  | "MISSING_RATE_CARD"
  | "MISSING_COD_SURCHARGE"
  | "INVALID_INPUT";

export interface RateError {
  code: RateErrorCode;
  message: string;
}

export type RateResult =
  | { ok: true; breakdown: ChargeBreakdown }
  | { ok: false; error: RateError };
