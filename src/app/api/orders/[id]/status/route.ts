import { z } from "zod";
import { OrderStatus } from "@/generated/prisma/enums";
import { ApiError, handleError, ok } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { transitionOrder } from "@/lib/orders";

const bodySchema = z.object({
  status: z.enum(OrderStatus),
  note: z.string().trim().max(500).optional(),
});

// Agents advance their own orders through the legal lifecycle;
// admins can override to any status (logged as ADMIN in history).
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireAuth("AGENT", "ADMIN");
    const { id } = await ctx.params;
    const body = bodySchema.parse(await request.json());

    if (session.role === "AGENT") {
      const order = await prisma.order.findUnique({
        where: { id },
        include: { assignedAgent: true },
      });
      if (!order) throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found");
      if (order.assignedAgent?.userId !== session.userId) {
        throw new ApiError(403, "FORBIDDEN", "This order is not assigned to you");
      }
    }

    const order = await transitionOrder({
      orderId: id,
      to: body.status,
      actor: { id: session.userId, role: session.role },
      note:
        body.note ??
        (session.role === "ADMIN" ? `Status override to ${body.status} by admin` : undefined),
      override: session.role === "ADMIN",
    });

    return ok(order);
  } catch (e) {
    return handleError(e);
  }
}
