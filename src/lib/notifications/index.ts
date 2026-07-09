import type { OrderStatus } from "@/generated/prisma/enums";
import { prisma } from "../db";
import { statusMessage, statusSubject } from "./messages";
import { getEmailProvider, getSmsProvider } from "./providers";

export { statusMessage, statusSubject };

interface CustomerContact {
  id: string;
  email: string;
  phone: string | null;
}

/**
 * Notify the customer about an order status change on EMAIL and (when a phone
 * number exists) SMS. Each attempt is recorded as a Notification row:
 *   SENT   — provider accepted it
 *   FAILED — provider errored
 *   LOGGED — no provider configured; message written to the server log
 * Never throws: a notification problem must not fail the status transition.
 */
export async function notifyStatusChange(
  orderId: string,
  status: OrderStatus,
  customer: CustomerContact,
): Promise<void> {
  const message = statusMessage(orderId, status);
  const subject = statusSubject(orderId, status);

  await Promise.all([
    dispatch("EMAIL", orderId, customer, message, async () => {
      const provider = getEmailProvider();
      if (!provider) return "LOGGED";
      await provider.send(customer.email, subject, message);
      return "SENT";
    }),
    customer.phone
      ? dispatch("SMS", orderId, customer, message, async () => {
          const provider = getSmsProvider();
          if (!provider) return "LOGGED";
          await provider.send(customer.phone as string, message);
          return "SENT";
        })
      : Promise.resolve(),
  ]);
}

async function dispatch(
  channel: "EMAIL" | "SMS",
  orderId: string,
  customer: CustomerContact,
  message: string,
  send: () => Promise<"SENT" | "LOGGED">,
): Promise<void> {
  let status: "SENT" | "FAILED" | "LOGGED";
  try {
    status = await send();
    if (status === "LOGGED") {
      console.log(`[notification:${channel}] (no provider configured) to=${customer.email} order=${orderId}: ${message}`);
    }
  } catch (e) {
    status = "FAILED";
    console.error(`[notification:${channel}] send failed for order=${orderId}:`, e);
  }

  try {
    await prisma.notification.create({
      data: { orderId, customerId: customer.id, channel, message, status },
    });
  } catch (e) {
    console.error(`[notification:${channel}] failed to record row for order=${orderId}:`, e);
  }
}
