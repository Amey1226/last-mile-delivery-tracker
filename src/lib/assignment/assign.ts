import type { Role } from "@/generated/prisma/enums";
import { ApiError } from "../api";
import { prisma } from "../db";
import { transitionOrder } from "../orders";
import { selectAgent } from "./select";

interface Actor {
  id: string;
  role: Role;
}

/**
 * Assign an order to an agent and move it to ASSIGNED (history + notification
 * via transitionOrder). `agentId` given → manual assignment; omitted → auto:
 * nearest AVAILABLE agent, pickup-zone match first (see selectAgent).
 *
 * Returns the updated order, or null when auto-assignment found no available
 * agent — the order then stays unassigned (CREATED) and can be retried.
 */
export async function assignOrder(params: {
  orderId: string;
  actor: Actor;
  agentId?: string;
  /** Deprioritize this agent (fresh-agent preference on reassignment). */
  previousAgentId?: string;
  note?: string;
}) {
  const { orderId, actor, agentId, previousAgentId, note } = params;

  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found");
  if (order.currentStatus !== "CREATED") {
    throw new ApiError(
      409,
      "NOT_ASSIGNABLE",
      `Only CREATED orders can be assigned (order is ${order.currentStatus})`,
    );
  }

  let chosenAgentId = agentId;
  if (!chosenAgentId) {
    const candidates = await prisma.agent.findMany({
      select: { id: true, currentZoneId: true, lat: true, lng: true, status: true },
    });
    const picked = selectAgent(candidates, {
      pickupZoneId: order.pickupZoneId,
      previousAgentId,
    });
    if (!picked) return null;
    chosenAgentId = picked.id;
  }

  return transitionOrder({
    orderId,
    to: "ASSIGNED",
    actor,
    note: note ?? (agentId ? "Agent assigned manually by admin" : "Agent auto-assigned"),
    assignAgentId: chosenAgentId,
  });
}
