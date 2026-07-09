import { fail, handleError, ok } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { calculateCharge, loadRateConfig } from "@/lib/rate-engine";
import { orderInputSchema, rateErrorStatus } from "../schema";

// Charge preview shown to the customer BEFORE the order is created.
export async function POST(request: Request) {
  try {
    await requireAuth("CUSTOMER", "ADMIN");
    const input = orderInputSchema.parse(await request.json());

    const config = await loadRateConfig();
    const result = calculateCharge(input, config);
    if (!result.ok) {
      return fail(rateErrorStatus(result.error), result.error.code, result.error.message);
    }
    return ok(result.breakdown);
  } catch (e) {
    return handleError(e);
  }
}
