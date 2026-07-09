import type { OrderStatus } from "@/generated/prisma/enums";

/**
 * Agent-legal lifecycle: CREATED → ASSIGNED → PICKED_UP → IN_TRANSIT →
 * OUT_FOR_DELIVERY → DELIVERED | FAILED. Admin overrides bypass this map
 * (checked at the route layer) but are still history-logged.
 */
const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  CREATED: ["ASSIGNED"],
  ASSIGNED: ["PICKED_UP"],
  PICKED_UP: ["IN_TRANSIT"],
  IN_TRANSIT: ["OUT_FOR_DELIVERY"],
  OUT_FOR_DELIVERY: ["DELIVERED", "FAILED"],
  DELIVERED: [],
  FAILED: [],
};

export function nextStatuses(from: OrderStatus): OrderStatus[] {
  return [...TRANSITIONS[from]];
}

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

/** Terminal statuses release the assigned agent back to AVAILABLE. */
export function isTerminal(status: OrderStatus): boolean {
  return TRANSITIONS[status].length === 0;
}
