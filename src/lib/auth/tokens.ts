import { SignJWT, jwtVerify } from "jose";
import type { Role } from "@/generated/prisma/enums";

/** Payload embedded in the session JWT (httpOnly cookie). */
export interface SessionPayload {
  userId: string;
  role: Role;
  name: string;
  email: string;
}

export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

function secretKey(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET environment variable is not set");
  return new TextEncoder().encode(secret);
}

export async function signSession(
  payload: SessionPayload,
  opts?: { expiresInSeconds?: number },
): Promise<string> {
  const ttl = opts?.expiresInSeconds ?? SESSION_TTL_SECONDS;
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt(now)
    .setExpirationTime(now + ttl)
    .sign(secretKey());
}

/** Returns the payload for a valid, untampered, unexpired token; null otherwise. */
export async function verifySession(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"] });
    const { userId, role, name, email } = payload as Partial<SessionPayload>;
    if (!userId || !role || !name || !email) return null;
    return { userId, role, name, email };
  } catch {
    return null;
  }
}
