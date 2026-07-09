import type { AgentStatus } from "@/generated/prisma/enums";

export interface Coords {
  lat: number;
  lng: number;
}

export interface CandidateAgent {
  id: string;
  currentZoneId: string | null;
  lat: number | null;
  lng: number | null;
  status: AgentStatus;
}

export interface SelectOptions {
  pickupZoneId: string;
  /** When known, used to rank candidates by proximity. */
  pickupCoords?: Coords;
  /** On reassignment after a failed attempt: deprioritize this agent. */
  previousAgentId?: string;
}

const EARTH_RADIUS_KM = 6371;

/** Great-circle distance in km (haversine). */
export function distanceKm(a: Coords, b: Coords): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

/**
 * Pick the best agent for an order:
 * 1. AVAILABLE agents in the pickup zone come first (zone match is primary).
 * 2. Within a tier, a previous (failed-attempt) agent ranks last.
 * 3. Ties broken by distance to pickup when coordinates are known.
 * 4. No in-zone agent → nearest AVAILABLE agent overall.
 * Returns null when no agent is AVAILABLE at all.
 */
export function selectAgent(
  candidates: CandidateAgent[],
  opts: SelectOptions,
): CandidateAgent | null {
  const available = candidates.filter((c) => c.status === "AVAILABLE");
  if (available.length === 0) return null;

  const rank = (c: CandidateAgent): [number, number, number] => {
    const inZone = c.currentZoneId === opts.pickupZoneId ? 0 : 1;
    const isPrevious = c.id === opts.previousAgentId ? 1 : 0;
    const distance =
      opts.pickupCoords && c.lat != null && c.lng != null
        ? distanceKm(opts.pickupCoords, { lat: c.lat, lng: c.lng })
        : Number.POSITIVE_INFINITY;
    return [inZone, isPrevious, distance];
  };

  return available.reduce((best, c) => {
    const [a, b2] = [rank(best), rank(c)];
    for (let i = 0; i < a.length; i++) {
      if (b2[i] < a[i]) return c;
      if (b2[i] > a[i]) return best;
    }
    return best; // full tie → keep earlier candidate (stable)
  });
}
