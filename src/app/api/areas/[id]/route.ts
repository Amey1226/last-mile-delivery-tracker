import { z } from "zod";
import { handleError, ok } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";

const patchSchema = z.object({
  name: z.string().trim().min(2).optional(),
  pincode: z.string().trim().min(4).max(10).optional(),
  zoneId: z.string().min(1).optional(),
});

export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    await requireAuth("ADMIN");
    const { id } = await ctx.params;
    const body = patchSchema.parse(await request.json());
    const area = await prisma.area.update({
      where: { id },
      data: body,
      include: { zone: true },
    });
    return ok(area);
  } catch (e) {
    return handleError(e);
  }
}
