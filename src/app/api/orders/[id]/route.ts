import { ApiError, handleError, ok } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ORDER_INCLUDE, serializeOrder } from "@/lib/orders";

// Order detail with the full tracking timeline (immutable history).
export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireAuth();
    const { id } = await ctx.params;

    const order = await prisma.order.findUnique({
      where: { id },
      include: {
        ...ORDER_INCLUDE,
        statusHistory: { orderBy: { timestamp: "asc" } },
        notifications: { orderBy: { sentAt: "desc" } },
      },
    });
    if (!order) throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found");

    const isOwner = session.role === "CUSTOMER" && order.customerId === session.userId;
    const isAssignedAgent =
      session.role === "AGENT" && order.assignedAgent?.user.id === session.userId;
    if (!isOwner && !isAssignedAgent && session.role !== "ADMIN") {
      throw new ApiError(403, "FORBIDDEN", "You do not have access to this order");
    }

    return ok(serializeOrder(order));
  } catch (e) {
    return handleError(e);
  }
}
