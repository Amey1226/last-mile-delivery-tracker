import { describe, expect, test } from "vitest";
import { canTransition, isTerminal, nextStatuses } from "../src/lib/status-machine";

describe("agent-legal transitions", () => {
  test.each([
    ["CREATED", "ASSIGNED"],
    ["ASSIGNED", "PICKED_UP"],
    ["PICKED_UP", "IN_TRANSIT"],
    ["IN_TRANSIT", "OUT_FOR_DELIVERY"],
    ["OUT_FOR_DELIVERY", "DELIVERED"],
    ["OUT_FOR_DELIVERY", "FAILED"],
  ] as const)("%s → %s is allowed", (from, to) => {
    expect(canTransition(from, to)).toBe(true);
  });

  test.each([
    ["CREATED", "DELIVERED"], // skipping the chain
    ["CREATED", "PICKED_UP"],
    ["ASSIGNED", "OUT_FOR_DELIVERY"],
    ["PICKED_UP", "ASSIGNED"], // going backwards
    ["IN_TRANSIT", "PICKED_UP"],
    ["DELIVERED", "FAILED"], // out of a terminal state
    ["FAILED", "OUT_FOR_DELIVERY"],
    ["DELIVERED", "DELIVERED"], // self-transition
    ["ASSIGNED", "FAILED"], // failing before out-for-delivery
  ] as const)("%s → %s is rejected", (from, to) => {
    expect(canTransition(from, to)).toBe(false);
  });

  test("OUT_FOR_DELIVERY offers exactly DELIVERED and FAILED", () => {
    expect(nextStatuses("OUT_FOR_DELIVERY").sort()).toEqual(["DELIVERED", "FAILED"]);
  });

  test("terminal states offer no next statuses", () => {
    expect(nextStatuses("DELIVERED")).toEqual([]);
    expect(nextStatuses("FAILED")).toEqual([]);
  });
});

describe("terminal detection", () => {
  test.each([["DELIVERED"], ["FAILED"]] as const)("%s is terminal", (s) => {
    expect(isTerminal(s)).toBe(true);
  });

  test.each([["CREATED"], ["ASSIGNED"], ["PICKED_UP"], ["IN_TRANSIT"], ["OUT_FOR_DELIVERY"]] as const)(
    "%s is not terminal",
    (s) => {
      expect(isTerminal(s)).toBe(false);
    },
  );
});
