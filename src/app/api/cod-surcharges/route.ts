import { z } from "zod";
import { handleError, ok } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";

const surchargeSchema = z.object({
  orderType: z.enum(["B2B", "B2C"]),
  amount: z.number().nonnegative(),
});

export async function GET() {
  try {
    await requireAuth("ADMIN");
    const surcharges = await prisma.codSurcharge.findMany({ orderBy: { orderType: "asc" } });
    return ok(surcharges);
  } catch (e) {
    return handleError(e);
  }
}

// Upsert by orderType — one surcharge per order type.
export async function PUT(request: Request) {
  try {
    await requireAuth("ADMIN");
    const body = surchargeSchema.parse(await request.json());
    const surcharge = await prisma.codSurcharge.upsert({
      where: { orderType: body.orderType },
      update: { amount: body.amount },
      create: body,
    });
    return ok(surcharge);
  } catch (e) {
    return handleError(e);
  }
}
