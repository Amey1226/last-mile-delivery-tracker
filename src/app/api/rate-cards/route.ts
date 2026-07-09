import { z } from "zod";
import { handleError, ok } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";

const rateCardSchema = z.object({
  orderType: z.enum(["B2B", "B2C"]),
  rateType: z.enum(["INTRA", "INTER"]),
  perKgRate: z.number().positive(),
  baseRate: z.number().nonnegative().nullable().optional(),
});

export async function GET() {
  try {
    await requireAuth("ADMIN");
    const cards = await prisma.rateCard.findMany({
      orderBy: [{ orderType: "asc" }, { rateType: "asc" }],
    });
    return ok(cards);
  } catch (e) {
    return handleError(e);
  }
}

// Upsert by (orderType, rateType) — there is exactly one card per combination.
export async function PUT(request: Request) {
  try {
    await requireAuth("ADMIN");
    const body = rateCardSchema.parse(await request.json());
    const card = await prisma.rateCard.upsert({
      where: { orderType_rateType: { orderType: body.orderType, rateType: body.rateType } },
      update: { perKgRate: body.perKgRate, baseRate: body.baseRate ?? null },
      create: {
        orderType: body.orderType,
        rateType: body.rateType,
        perKgRate: body.perKgRate,
        baseRate: body.baseRate ?? null,
      },
    });
    return ok(card);
  } catch (e) {
    return handleError(e);
  }
}
