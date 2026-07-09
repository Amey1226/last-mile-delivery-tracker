import { z } from "zod";
import { handleError, ok } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";

const patchSchema = z.object({
  name: z.string().trim().min(2).optional(),
  code: z.string().trim().min(2).max(10).toUpperCase().optional(),
});

export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    await requireAuth("ADMIN");
    const { id } = await ctx.params;
    const body = patchSchema.parse(await request.json());
    const zone = await prisma.zone.update({ where: { id }, data: body });
    return ok(zone);
  } catch (e) {
    return handleError(e);
  }
}
