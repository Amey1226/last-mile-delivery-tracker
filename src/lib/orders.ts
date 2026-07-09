import type { OrderStatus, Role } from "@/generated/prisma/enums";
import { ApiError } from "./api";
import { prisma } from "./db";
import { notifyStatusChange } from "./notifications";
import { canTransition, isTerminal } from "./status-machine";

/** Standard include for order payloads across list/detail endpoints. */
export const ORDER_INCLUDE = {
  customer: { select: { id: true, name: true, email: true, phone: true } },
  pickupArea: { select: { id: true, name: true, pincode: true } },
  dropArea: { select: { id: true, name: true, pincode: true } },
  pickupZone: { select: { id: true, name: true, code: true } },
  dropZone: { select: { id: true, name: true, code: true } },
  assignedAgent: {
    select: {
      id: true,
      status: true,
      user: { select: { id: true, name: true, phone: true } },
    },
  },
} as const;

const DECIMAL_FIELDS = [
  "lengthCm",
  "breadthCm",
  "heightCm",
  "actualWeightKg",
  "volumetricWeightKg",
  "chargeableWeightKg",
  "baseCharge",
  "codSurcharge",
  "totalCharge",
] as const;

/** Prisma Decimal → number so JSON responses carry numbers, not strings. */
export function serializeOrder<T extends Record<string, unknown>>(order: T): T {
  const out: Record<string, unknown> = { ...order };
  for (const field of DECIMAL_FIELDS) {
    if (out[field] != null) out[field] = Number(out[field]);
  }
  return out as T;
}

interface Actor {
  id: string;
  role: Role;
}

/**
 * The single write-path for every status change (agent advance, admin
 * override, assignment, reschedule). In one transaction: update the order,
 * append the immutable history row, and release a terminally-finished
 * order's agent. Afterwards (outside the transaction) notify the customer.
 */
export async function transitionOrder(params: {
  orderId: string;
  to: OrderStatus;
  actor: Actor;
  note?: string;
  /** Admin override: skip the agent-legal transition check. */
  override?: boolean;
  /** Extra order fields to set atomically with the status change. */
  orderData?: Record<string, unknown>;
  /** Assign this agent atomically: verifies AVAILABLE, marks BUSY. */
  assignAgentId?: string;
}) {
  const { orderId, to, actor, note, override = false, orderData, assignAgentId } = params;

  const updated = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      include: { assignedAgent: true },
    });
    if (!order) throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found");

    if (order.currentStatus === to) {
      throw new ApiError(409, "SAME_STATUS", `Order is already ${to}`);
    }
    if (!override && !canTransition(order.currentStatus, to)) {
      throw new ApiError(
        409,
        "INVALID_TRANSITION",
        `Cannot move from ${order.currentStatus} to ${to}`,
      );
    }

    // A terminal status releases the assigned agent for new work.
    if (isTerminal(to) && order.assignedAgentId) {
      await tx.agent.update({
        where: { id: order.assignedAgentId },
        data: { status: "AVAILABLE" },
      });
    }

    // Assignment: re-check availability inside the transaction (two admins
    // auto-assigning concurrently must not double-book an agent), then BUSY.
    if (assignAgentId) {
      const claimed = await tx.agent.updateMany({
        where: { id: assignAgentId, status: "AVAILABLE" },
        data: { status: "BUSY" },
      });
      if (claimed.count === 0) {
        const exists = await tx.agent.findUnique({ where: { id: assignAgentId } });
        if (!exists) throw new ApiError(404, "AGENT_NOT_FOUND", "Agent not found");
        throw new ApiError(409, "AGENT_UNAVAILABLE", "Agent is not available");
      }
    }

    const result = await tx.order.update({
      where: { id: orderId },
      data: {
        currentStatus: to,
        ...(assignAgentId ? { assignedAgentId: assignAgentId } : {}),
        ...(orderData ?? {}),
      },
      include: ORDER_INCLUDE,
    });

    await tx.orderStatusHistory.create({
      data: {
        orderId,
        status: to,
        actorId: actor.id,
        actorRole: actor.role,
        note,
      },
    });

    return result;
  });

  await notifyStatusChange(orderId, to, {
    id: updated.customer.id,
    email: updated.customer.email,
    phone: updated.customer.phone,
  });

  return serializeOrder(updated);
}
