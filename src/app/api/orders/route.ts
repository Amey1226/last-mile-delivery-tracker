import type { NextRequest } from "next/server";
import type { OrderStatus } from "@/generated/prisma/enums";
import { ApiError, fail, handleError, ok } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { notifyStatusChange } from "@/lib/notifications";
import { ORDER_INCLUDE, serializeOrder } from "@/lib/orders";
import { calculateCharge, loadRateConfig } from "@/lib/rate-engine";
import { OrderStatus as OrderStatusEnum } from "@/generated/prisma/enums";
import { createOrderSchema, rateErrorStatus } from "./schema";

// Create an order. The charge is recomputed server-side — the client-side
// quote is display-only and never trusted.
export async function POST(request: Request) {
  try {
    const session = await requireAuth("CUSTOMER", "ADMIN");
    const body = createOrderSchema.parse(await request.json());

    let customerId = session.userId;
    if (session.role === "ADMIN") {
      if (!body.customerId) {
        throw new ApiError(400, "CUSTOMER_REQUIRED", "customerId is required when an admin creates an order");
      }
      const customer = await prisma.user.findUnique({ where: { id: body.customerId } });
      if (!customer || customer.role !== "CUSTOMER") {
        throw new ApiError(404, "CUSTOMER_NOT_FOUND", "No customer with that id");
      }
      customerId = customer.id;
    } else if (body.customerId && body.customerId !== session.userId) {
      throw new ApiError(403, "FORBIDDEN", "Customers can only place orders for themselves");
    }

    const config = await loadRateConfig();
    const result = calculateCharge(body, config);
    if (!result.ok) {
      return fail(rateErrorStatus(result.error), result.error.code, result.error.message);
    }
    const b = result.breakdown;

    const order = await prisma.$transaction(async (tx) => {
      const created = await tx.order.create({
        data: {
          customerId,
          createdById: session.userId,
          pickupAddress: body.pickupAddress,
          pickupAreaId: body.pickupAreaId,
          dropAddress: body.dropAddress,
          dropAreaId: body.dropAreaId,
          lengthCm: body.lengthCm,
          breadthCm: body.breadthCm,
          heightCm: body.heightCm,
          actualWeightKg: body.actualWeightKg,
          volumetricWeightKg: b.volumetricWeightKg,
          chargeableWeightKg: b.chargeableWeightKg,
          orderType: body.orderType,
          paymentType: body.paymentType,
          pickupZoneId: b.pickupZone.id,
          dropZoneId: b.dropZone.id,
          rateType: b.rateType,
          baseCharge: b.baseCharge,
          codSurcharge: b.codSurcharge,
          totalCharge: b.totalCharge,
          currentStatus: "CREATED",
        },
        include: ORDER_INCLUDE,
      });
      await tx.orderStatusHistory.create({
        data: {
          orderId: created.id,
          status: "CREATED",
          actorId: session.userId,
          actorRole: session.role,
          note: session.role === "ADMIN" ? "Order created by admin on behalf of customer" : "Order created",
        },
      });
      return created;
    });

    await notifyStatusChange(order.id, "CREATED", {
      id: order.customer.id,
      email: order.customer.email,
      phone: order.customer.phone,
    });

    return ok({ order: serializeOrder(order), breakdown: b }, 201);
  } catch (e) {
    return handleError(e);
  }
}

// Role-scoped list. Admin can filter: ?status=&zoneId=&agentId=&customerId=
export async function GET(request: NextRequest) {
  try {
    const session = await requireAuth();
    const params = request.nextUrl.searchParams;

    let where: Record<string, unknown>;
    if (session.role === "CUSTOMER") {
      where = { customerId: session.userId };
    } else if (session.role === "AGENT") {
      where = { assignedAgent: { userId: session.userId } };
    } else {
      where = {};
      const status = params.get("status");
      if (status) {
        if (!(status in OrderStatusEnum)) {
          throw new ApiError(400, "INVALID_STATUS", `Unknown status: ${status}`);
        }
        where.currentStatus = status as OrderStatus;
      }
      const zoneId = params.get("zoneId");
      if (zoneId) where.OR = [{ pickupZoneId: zoneId }, { dropZoneId: zoneId }];
      const agentId = params.get("agentId");
      if (agentId) where.assignedAgentId = agentId;
      const customerId = params.get("customerId");
      if (customerId) where.customerId = customerId;
    }

    const orders = await prisma.order.findMany({
      where,
      include: ORDER_INCLUDE,
      orderBy: { createdAt: "desc" },
    });
    return ok(orders.map(serializeOrder));
  } catch (e) {
    return handleError(e);
  }
}
