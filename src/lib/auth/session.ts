import { cookies } from "next/headers";
import type { Role } from "@/generated/prisma/enums";
import { ApiError } from "../api";
import { SESSION_TTL_SECONDS, signSession, verifySession, type SessionPayload } from "./tokens";

export const SESSION_COOKIE = "session";

export async function setSessionCookie(payload: SessionPayload): Promise<void> {
  const token = await signSession(payload);
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

/** Session from the request cookie, or null when absent/invalid/expired. */
export async function getSession(): Promise<SessionPayload | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return verifySession(token);
}

/**
 * Role guard used by every protected API route. With no arguments any
 * authenticated user passes; otherwise the session role must be listed.
 * Throws ApiError (401/403) for handleError() to map.
 */
export async function requireAuth(...roles: Role[]): Promise<SessionPayload> {
  const session = await getSession();
  if (!session) {
    throw new ApiError(401, "UNAUTHENTICATED", "You must be logged in");
  }
  if (roles.length > 0 && !roles.includes(session.role)) {
    throw new ApiError(403, "FORBIDDEN", "You do not have permission to do this");
  }
  return session;
}
