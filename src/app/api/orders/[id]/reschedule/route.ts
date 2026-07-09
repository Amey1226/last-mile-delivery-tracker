import { z } from "zod";
import { ApiError, handleError, ok } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { assignOrder } from "@/lib/assignment";
import { transitionOrder } from "@/lib/orders";

const bodySchema = z.object({
  rescheduledDate: z.coerce.date().refine((d) => d.getTime() > Date.now(), {
    message: "Reschedule date must be in the future",
  }),
});

// Failed-delivery flow: the customer (or admin) picks a new date; the order
// re-enters the pipeline (CREATED) and a fresh agent is auto-assigned.
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireAuth("CUSTOMER", "ADMIN");
    const { id } = await ctx.params;
    const body = bodySchema.parse(await request.json());

    const order = await prisma.order.findUnique({ where: { id } });
    if (!order) throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found");
    if (session.role === "CUSTOMER" && order.customerId !== session.userId) {
      throw new ApiError(403, "FORBIDDEN", "You do not have access to this order");
    }
    if (order.currentStatus !== "FAILED") {
      throw new ApiError(409, "NOT_FAILED", "Only failed deliveries can be rescheduled");
    }

    const previousAgentId = order.assignedAgentId ?? undefined;
    const actor = { id: session.userId, role: session.role };

    // FAILED → CREATED is outside the agent-legal chain; it is the one
    // system-sanctioned re-entry point, so it uses an override + clear note.
    await transitionOrder({
      orderId: id,
      to: "CREATED",
      actor,
      override: true,
      note: `Delivery rescheduled to ${body.rescheduledDate.toISOString().slice(0, 10)}`,
      orderData: { rescheduledDate: body.rescheduledDate, assignedAgentId: null },
    });

    const assigned = await assignOrder({
      orderId: id,
      actor,
      previousAgentId,
      note: "Agent auto-assigned for rescheduled delivery",
    });

    if (!assigned) {
      const current = await prisma.order.findUnique({ where: { id } });
      return ok({
        rescheduled: true,
        assigned: false,
        reason: "No available agent — an admin can retry assignment",
        order: current,
      });
    }
    return ok({ rescheduled: true, assigned: true, order: assigned });
  } catch (e) {
    return handleError(e);
  }
}
