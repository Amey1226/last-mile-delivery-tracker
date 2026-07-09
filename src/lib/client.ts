// Browser-side helpers: typed fetch wrapper, shared types, formatters.

export interface Session {
  userId: string;
  role: "CUSTOMER" | "AGENT" | "ADMIN";
  name: string;
  email: string;
}

export interface ZoneRef {
  id: string;
  name: string;
  code: string;
}

export interface AreaRef {
  id: string;
  name: string;
  pincode: string;
  zone?: ZoneRef;
  zoneId?: string;
}

export interface Breakdown {
  volumetricWeightKg: number;
  actualWeightKg: number;
  chargeableWeightKg: number;
  pickupZone: ZoneRef;
  dropZone: ZoneRef;
  rateType: "INTRA" | "INTER";
  appliedRateCard: {
    id: string;
    orderType: "B2B" | "B2C";
    rateType: "INTRA" | "INTER";
    perKgRate: number;
    baseRate: number | null;
  };
  baseCharge: number;
  codSurcharge: number;
  totalCharge: number;
}

export type OrderStatus =
  | "CREATED"
  | "ASSIGNED"
  | "PICKED_UP"
  | "IN_TRANSIT"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "FAILED";

export interface HistoryRow {
  id: string;
  status: OrderStatus;
  actorRole: "CUSTOMER" | "AGENT" | "ADMIN";
  note: string | null;
  timestamp: string;
}

export interface NotificationRow {
  id: string;
  channel: "EMAIL" | "SMS";
  message: string;
  status: "SENT" | "FAILED" | "LOGGED";
  sentAt: string;
}

export interface Order {
  id: string;
  customerId: string;
  pickupAddress: string;
  dropAddress: string;
  pickupArea: AreaRef;
  dropArea: AreaRef;
  pickupZone: ZoneRef;
  dropZone: ZoneRef;
  lengthCm: number;
  breadthCm: number;
  heightCm: number;
  actualWeightKg: number;
  volumetricWeightKg: number;
  chargeableWeightKg: number;
  orderType: "B2B" | "B2C";
  paymentType: "PREPAID" | "COD";
  rateType: "INTRA" | "INTER";
  baseCharge: number;
  codSurcharge: number;
  totalCharge: number;
  currentStatus: OrderStatus;
  rescheduledDate: string | null;
  createdAt: string;
  customer: { id: string; name: string; email: string; phone: string | null };
  assignedAgent: {
    id: string;
    status: string;
    user: { id: string; name: string; phone: string | null };
  } | null;
  statusHistory?: HistoryRow[];
  notifications?: NotificationRow[];
}

export interface AgentRow {
  id: string;
  status: "AVAILABLE" | "BUSY" | "OFFLINE";
  user: { id: string; name: string; email: string; phone: string | null };
  currentZone: ZoneRef | null;
}

export class ApiClientError extends Error {
  constructor(
    public code: string,
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

/** Fetch wrapper: unwraps { data } and throws ApiClientError on { error }. */
export async function api<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {};
  const res = await fetch(path, {
    ...rest,
    headers: {
      ...(json !== undefined ? { "Content-Type": "application/json" } : {}),
      ...rest.headers,
    },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  const payload = (await res.json().catch(() => ({}))) as {
    data?: T;
    error?: { code: string; message: string };
  };
  if (!res.ok || payload.error) {
    const err = payload.error ?? { code: "UNKNOWN", message: `Request failed (${res.status})` };
    throw new ApiClientError(err.code, err.message, res.status);
  }
  return payload.data as T;
}

export const inr = (n: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(n);

export const kg = (n: number) => `${n} kg`;

export const shortId = (id: string) => id.slice(-8).toUpperCase();

export const dateTime = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

export const dateOnly = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });

export const STATUS_LABEL: Record<OrderStatus, string> = {
  CREATED: "Created",
  ASSIGNED: "Assigned",
  PICKED_UP: "Picked up",
  IN_TRANSIT: "In transit",
  OUT_FOR_DELIVERY: "Out for delivery",
  DELIVERED: "Delivered",
  FAILED: "Failed",
};

export const STATUS_BADGE: Record<OrderStatus, string> = {
  CREATED: "bg-stone-100 text-stone-700 border-stone-300",
  ASSIGNED: "bg-sky-50 text-sky-800 border-sky-200",
  PICKED_UP: "bg-indigo-50 text-indigo-800 border-indigo-200",
  IN_TRANSIT: "bg-violet-50 text-violet-800 border-violet-200",
  OUT_FOR_DELIVERY: "bg-accent-soft text-accent-deep border-orange-200",
  DELIVERED: "bg-green-50 text-green-800 border-green-200",
  FAILED: "bg-red-50 text-red-800 border-red-200",
};

/** Agent-legal next steps (mirrors src/lib/status-machine.ts for the UI). */
export const NEXT_STATUS: Record<OrderStatus, OrderStatus[]> = {
  CREATED: ["ASSIGNED"],
  ASSIGNED: ["PICKED_UP"],
  PICKED_UP: ["IN_TRANSIT"],
  IN_TRANSIT: ["OUT_FOR_DELIVERY"],
  OUT_FOR_DELIVERY: ["DELIVERED", "FAILED"],
  DELIVERED: [],
  FAILED: [],
};

export const ALL_STATUSES: OrderStatus[] = [
  "CREATED",
  "ASSIGNED",
  "PICKED_UP",
  "IN_TRANSIT",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "FAILED",
];
