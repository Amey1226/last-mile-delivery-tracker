import { z } from "zod";
import { handleError, ok } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { assignOrder } from "@/lib/assignment";

const bodySchema = z.object({
  /** Present → manual assignment of this agent; absent → auto-assign. */
  agentId: z.string().min(1).optional(),
});

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireAuth("ADMIN");
    const { id } = await ctx.params;
    const body = bodySchema.parse(await request.json().catch(() => ({})));

    const order = await assignOrder({
      orderId: id,
      actor: { id: session.userId, role: session.role },
      agentId: body.agentId,
    });

    if (!order) {
      return ok({ assigned: false, reason: "No available agent — retry later" });
    }
    return ok({ assigned: true, order });
  } catch (e) {
    return handleError(e);
  }
}
