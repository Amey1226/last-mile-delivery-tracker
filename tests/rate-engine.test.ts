import { describe, expect, test } from "vitest";
import { calculateCharge } from "../src/lib/rate-engine/calculate";
import type { RateConfig, RateInput } from "../src/lib/rate-engine/types";

const zoneNorth = { id: "zone-north", name: "North Zone", code: "NORTH" };
const zoneSouth = { id: "zone-south", name: "South Zone", code: "SOUTH" };

// Areas: a1, a2 in North; a3 in South (mirrors admin Area→Zone mapping).
const config: RateConfig = {
  areaZones: {
    "area-1": zoneNorth,
    "area-2": zoneNorth,
    "area-3": zoneSouth,
  },
  rateCards: [
    { id: "rc-b2c-intra", orderType: "B2C", rateType: "INTRA", perKgRate: 30, baseRate: null },
    { id: "rc-b2c-inter", orderType: "B2C", rateType: "INTER", perKgRate: 50, baseRate: null },
    { id: "rc-b2b-intra", orderType: "B2B", rateType: "INTRA", perKgRate: 20, baseRate: 100 },
    { id: "rc-b2b-inter", orderType: "B2B", rateType: "INTER", perKgRate: 35, baseRate: 150 },
  ],
  codSurcharges: [
    { orderType: "B2C", amount: 25 },
    { orderType: "B2B", amount: 40 },
  ],
};

// Base input: 40×30×20 cm → volumetric (40*30*20)/5000 = 4.8 kg, actual 3 kg.
const baseInput: RateInput = {
  pickupAreaId: "area-1",
  dropAreaId: "area-3",
  lengthCm: 40,
  breadthCm: 30,
  heightCm: 20,
  actualWeightKg: 3,
  orderType: "B2C",
  paymentType: "PREPAID",
};

function expectOk(input: RateInput, cfg: RateConfig = config) {
  const result = calculateCharge(input, cfg);
  if (!result.ok) throw new Error(`expected ok, got error: ${result.error.code}`);
  return result.breakdown;
}

function expectError(input: RateInput, cfg: RateConfig = config) {
  const result = calculateCharge(input, cfg);
  if (result.ok) throw new Error("expected error, got ok");
  return result.error;
}

describe("zone detection and rate type", () => {
  test("same pickup/drop zone → INTRA", () => {
    const b = expectOk({ ...baseInput, pickupAreaId: "area-1", dropAreaId: "area-2" });
    expect(b.rateType).toBe("INTRA");
    expect(b.pickupZone.code).toBe("NORTH");
    expect(b.dropZone.code).toBe("NORTH");
    expect(b.appliedRateCard.id).toBe("rc-b2c-intra");
  });

  test("different pickup/drop zones → INTER", () => {
    const b = expectOk({ ...baseInput, pickupAreaId: "area-1", dropAreaId: "area-3" });
    expect(b.rateType).toBe("INTER");
    expect(b.pickupZone.code).toBe("NORTH");
    expect(b.dropZone.code).toBe("SOUTH");
    expect(b.appliedRateCard.id).toBe("rc-b2c-inter");
  });

  test("unmapped pickup area → UNMAPPED_PICKUP_AREA", () => {
    const e = expectError({ ...baseInput, pickupAreaId: "area-unknown" });
    expect(e.code).toBe("UNMAPPED_PICKUP_AREA");
  });

  test("unmapped drop area → UNMAPPED_DROP_AREA", () => {
    const e = expectError({ ...baseInput, dropAreaId: "area-unknown" });
    expect(e.code).toBe("UNMAPPED_DROP_AREA");
  });
});

describe("weight computation", () => {
  test("volumetric = L*B*H/5000, chargeable = volumetric when it exceeds actual", () => {
    const b = expectOk({ ...baseInput, actualWeightKg: 3 });
    expect(b.volumetricWeightKg).toBe(4.8);
    expect(b.chargeableWeightKg).toBe(4.8);
  });

  test("chargeable = actual when actual exceeds volumetric", () => {
    const b = expectOk({ ...baseInput, actualWeightKg: 10 });
    expect(b.volumetricWeightKg).toBe(4.8);
    expect(b.chargeableWeightKg).toBe(10);
  });

  test("volumetric weight is rounded to 3 decimals", () => {
    // 33×27×19 = 16929 / 5000 = 3.3858
    const b = expectOk({ ...baseInput, lengthCm: 33, breadthCm: 27, heightCm: 19, actualWeightKg: 1 });
    expect(b.volumetricWeightKg).toBe(3.386);
  });
});

describe("rate card selection and charges", () => {
  test("B2C INTER prepaid: 4.8 kg × 50 = 240, no surcharge", () => {
    const b = expectOk(baseInput);
    expect(b.baseCharge).toBe(240);
    expect(b.codSurcharge).toBe(0);
    expect(b.totalCharge).toBe(240);
  });

  test("B2B card adds its baseRate: 4.8 × 35 + 150 = 318", () => {
    const b = expectOk({ ...baseInput, orderType: "B2B" });
    expect(b.appliedRateCard.id).toBe("rc-b2b-inter");
    expect(b.baseCharge).toBe(318);
    expect(b.totalCharge).toBe(318);
  });

  test("B2B INTRA: 4.8 × 20 + 100 = 196", () => {
    const b = expectOk({ ...baseInput, orderType: "B2B", dropAreaId: "area-2" });
    expect(b.baseCharge).toBe(196);
  });

  test("missing rate card → MISSING_RATE_CARD", () => {
    const cfg = { ...config, rateCards: config.rateCards.filter((c) => c.id !== "rc-b2c-inter") };
    const e = expectError(baseInput, cfg);
    expect(e.code).toBe("MISSING_RATE_CARD");
    expect(e.message).toMatch(/B2C/);
    expect(e.message).toMatch(/INTER/);
  });

  test("charges are rounded to 2 decimals", () => {
    // chargeable 3.386 × 30 = 101.58 (INTRA B2C)
    const b = expectOk({
      ...baseInput,
      dropAreaId: "area-2",
      lengthCm: 33,
      breadthCm: 27,
      heightCm: 19,
      actualWeightKg: 1,
    });
    expect(b.baseCharge).toBe(101.58);
    expect(b.totalCharge).toBe(101.58);
  });
});

describe("COD surcharge", () => {
  test("COD adds the surcharge for the order type", () => {
    const b = expectOk({ ...baseInput, paymentType: "COD" });
    expect(b.codSurcharge).toBe(25);
    expect(b.totalCharge).toBe(265); // 240 + 25
  });

  test("B2B COD uses the B2B surcharge", () => {
    const b = expectOk({ ...baseInput, orderType: "B2B", paymentType: "COD" });
    expect(b.codSurcharge).toBe(40);
    expect(b.totalCharge).toBe(358); // 318 + 40
  });

  test("PREPAID never adds a surcharge", () => {
    const b = expectOk({ ...baseInput, paymentType: "PREPAID" });
    expect(b.codSurcharge).toBe(0);
  });

  test("COD with no configured surcharge → MISSING_COD_SURCHARGE", () => {
    const cfg = { ...config, codSurcharges: config.codSurcharges.filter((s) => s.orderType !== "B2C") };
    const e = expectError({ ...baseInput, paymentType: "COD" }, cfg);
    expect(e.code).toBe("MISSING_COD_SURCHARGE");
  });
});

describe("input validation", () => {
  test.each([
    ["zero length", { lengthCm: 0 }],
    ["negative breadth", { breadthCm: -1 }],
    ["zero height", { heightCm: 0 }],
    ["zero actual weight", { actualWeightKg: 0 }],
    ["NaN weight", { actualWeightKg: NaN }],
  ])("%s → INVALID_INPUT", (_label, overrides) => {
    const e = expectError({ ...baseInput, ...overrides });
    expect(e.code).toBe("INVALID_INPUT");
  });
});
