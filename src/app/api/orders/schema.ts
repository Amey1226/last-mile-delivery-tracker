import { z } from "zod";
import type { RateError } from "@/lib/rate-engine";

/** HTTP status for a rate-engine error: bad input → 400, missing config → 422. */
export function rateErrorStatus(error: RateError): number {
  return error.code === "INVALID_INPUT" ? 400 : 422;
}

/** Shared by /api/orders/quote and /api/orders (create). */
export const orderInputSchema = z.object({
  pickupAddress: z.string().trim().min(5, "Pickup address is too short"),
  pickupAreaId: z.string().min(1),
  dropAddress: z.string().trim().min(5, "Drop address is too short"),
  dropAreaId: z.string().min(1),
  lengthCm: z.number().positive(),
  breadthCm: z.number().positive(),
  heightCm: z.number().positive(),
  actualWeightKg: z.number().positive(),
  orderType: z.enum(["B2B", "B2C"]),
  paymentType: z.enum(["PREPAID", "COD"]),
});

export const createOrderSchema = orderInputSchema.extend({
  /** Admin only: place the order on behalf of this customer. */
  customerId: z.string().min(1).optional(),
});

export type OrderInput = z.infer<typeof orderInputSchema>;
