import type { OrderStatus } from "@/generated/prisma/enums";

const MESSAGES: Record<OrderStatus, (id: string) => string> = {
  CREATED: (id) => `Your order ${id} has been created. We'll notify you at every step.`,
  ASSIGNED: (id) => `A delivery agent has been assigned to your order ${id}.`,
  PICKED_UP: (id) => `Your order ${id} has been picked up.`,
  IN_TRANSIT: (id) => `Your order ${id} is in transit.`,
  OUT_FOR_DELIVERY: (id) => `Your order ${id} is out for delivery. It should arrive soon.`,
  DELIVERED: (id) => `Your order ${id} has been delivered. Thank you!`,
  FAILED: (id) =>
    `Delivery of your order ${id} failed. You can reschedule it from your orders page.`,
};

const SUBJECTS: Record<OrderStatus, string> = {
  CREATED: "Order confirmed",
  ASSIGNED: "Agent assigned",
  PICKED_UP: "Order picked up",
  IN_TRANSIT: "Order in transit",
  OUT_FOR_DELIVERY: "Out for delivery",
  DELIVERED: "Order delivered",
  FAILED: "Delivery attempt failed",
};

/** Customer-facing message for a status change; used for both email and SMS. */
export function statusMessage(orderId: string, status: OrderStatus): string {
  return MESSAGES[status](orderId);
}

export function statusSubject(orderId: string, status: OrderStatus): string {
  return `${SUBJECTS[status]} — ${orderId}`;
}
