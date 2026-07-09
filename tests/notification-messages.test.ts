import { describe, expect, test } from "vitest";
import { statusMessage, statusSubject } from "../src/lib/notifications/messages";
import { OrderStatus } from "../src/generated/prisma/enums";

describe("status notification messages", () => {
  test("every status has a non-empty message and subject mentioning the order id", () => {
    for (const status of Object.values(OrderStatus)) {
      const msg = statusMessage("ord-123", status);
      const subject = statusSubject("ord-123", status);
      expect(msg.length).toBeGreaterThan(10);
      expect(msg).toContain("ord-123");
      expect(subject.length).toBeGreaterThan(5);
      expect(subject).toContain("ord-123");
    }
  });

  test("FAILED message tells the customer they can reschedule", () => {
    expect(statusMessage("ord-123", "FAILED").toLowerCase()).toContain("reschedule");
  });

  test("DELIVERED message confirms delivery", () => {
    expect(statusMessage("ord-123", "DELIVERED").toLowerCase()).toContain("delivered");
  });
});
