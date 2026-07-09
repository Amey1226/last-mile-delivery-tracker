import { describe, expect, test } from "vitest";
import {
  distanceKm,
  selectAgent,
  type CandidateAgent,
} from "../src/lib/assignment/select";

function agent(overrides: Partial<CandidateAgent> & { id: string }): CandidateAgent {
  return { currentZoneId: null, lat: null, lng: null, status: "AVAILABLE", ...overrides };
}

const ZONE = "zone-north";

describe("distanceKm", () => {
  test("Delhi to Mumbai is roughly 1150 km", () => {
    const d = distanceKm({ lat: 28.6139, lng: 77.209 }, { lat: 19.076, lng: 72.8777 });
    expect(d).toBeGreaterThan(1100);
    expect(d).toBeLessThan(1200);
  });

  test("distance to self is 0", () => {
    expect(distanceKm({ lat: 12.9716, lng: 77.5946 }, { lat: 12.9716, lng: 77.5946 })).toBe(0);
  });
});

describe("selectAgent", () => {
  test("prefers an AVAILABLE agent in the pickup zone", () => {
    const picked = selectAgent(
      [
        agent({ id: "out-of-zone", currentZoneId: "zone-south" }),
        agent({ id: "in-zone", currentZoneId: ZONE }),
      ],
      { pickupZoneId: ZONE },
    );
    expect(picked?.id).toBe("in-zone");
  });

  test("skips BUSY and OFFLINE agents even in-zone", () => {
    const picked = selectAgent(
      [
        agent({ id: "busy", currentZoneId: ZONE, status: "BUSY" }),
        agent({ id: "offline", currentZoneId: ZONE, status: "OFFLINE" }),
        agent({ id: "free-elsewhere", currentZoneId: "zone-south" }),
      ],
      { pickupZoneId: ZONE },
    );
    expect(picked?.id).toBe("free-elsewhere");
  });

  test("returns null when no agent is AVAILABLE", () => {
    const picked = selectAgent(
      [
        agent({ id: "busy", currentZoneId: ZONE, status: "BUSY" }),
        agent({ id: "offline", status: "OFFLINE" }),
      ],
      { pickupZoneId: ZONE },
    );
    expect(picked).toBeNull();
  });

  test("returns null for an empty candidate list", () => {
    expect(selectAgent([], { pickupZoneId: ZONE })).toBeNull();
  });

  test("breaks in-zone ties by distance to pickup when coords are known", () => {
    const picked = selectAgent(
      [
        agent({ id: "far", currentZoneId: ZONE, lat: 28.7, lng: 77.4 }),
        agent({ id: "near", currentZoneId: ZONE, lat: 28.632, lng: 77.22 }),
      ],
      { pickupZoneId: ZONE, pickupCoords: { lat: 28.6329, lng: 77.2195 } },
    );
    expect(picked?.id).toBe("near");
  });

  test("agents with coords rank before agents without, given pickup coords", () => {
    const picked = selectAgent(
      [
        agent({ id: "no-coords", currentZoneId: ZONE }),
        agent({ id: "with-coords", currentZoneId: ZONE, lat: 28.64, lng: 77.21 }),
      ],
      { pickupZoneId: ZONE, pickupCoords: { lat: 28.6329, lng: 77.2195 } },
    );
    expect(picked?.id).toBe("with-coords");
  });

  test("falls back to nearest AVAILABLE agent overall when none in-zone", () => {
    const picked = selectAgent(
      [
        agent({ id: "south-far", currentZoneId: "zone-south", lat: 12.93, lng: 77.62 }),
        agent({ id: "west-near", currentZoneId: "zone-west", lat: 27.9, lng: 77.0 }),
      ],
      { pickupZoneId: ZONE, pickupCoords: { lat: 28.6329, lng: 77.2195 } },
    );
    expect(picked?.id).toBe("west-near");
  });

  test("deprioritizes the previous agent within the same tier (fresh agent preferred)", () => {
    const picked = selectAgent(
      [
        agent({ id: "previous", currentZoneId: ZONE }),
        agent({ id: "fresh", currentZoneId: ZONE }),
      ],
      { pickupZoneId: ZONE, previousAgentId: "previous" },
    );
    expect(picked?.id).toBe("fresh");
  });

  test("zone match still beats freshness: in-zone previous agent over out-of-zone fresh one", () => {
    const picked = selectAgent(
      [
        agent({ id: "previous-in-zone", currentZoneId: ZONE }),
        agent({ id: "fresh-out-of-zone", currentZoneId: "zone-south" }),
      ],
      { pickupZoneId: ZONE, previousAgentId: "previous-in-zone" },
    );
    expect(picked?.id).toBe("previous-in-zone");
  });

  test("previous agent is still picked when they are the only one available", () => {
    const picked = selectAgent([agent({ id: "previous", currentZoneId: ZONE })], {
      pickupZoneId: ZONE,
      previousAgentId: "previous",
    });
    expect(picked?.id).toBe("previous");
  });
});
