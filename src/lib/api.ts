import { NextResponse } from "next/server";
import { ZodError } from "zod";

// Consistent JSON shapes across every route:
//   success → { data: ... }
//   error   → { error: { code, message } }

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export function ok<T>(data: T, status = 200): NextResponse {
  return NextResponse.json({ data }, { status });
}

export function fail(status: number, code: string, message: string): NextResponse {
  return NextResponse.json({ error: { code, message } }, { status });
}

/** Catch-all for route handlers: maps known error types to the error shape. */
export function handleError(e: unknown): NextResponse {
  if (e instanceof ApiError) return fail(e.status, e.code, e.message);
  if (e instanceof ZodError) {
    const first = e.issues[0];
    const path = first.path.join(".");
    return fail(400, "VALIDATION_ERROR", path ? `${path}: ${first.message}` : first.message);
  }
  console.error("Unhandled API error:", e);
  return fail(500, "INTERNAL_ERROR", "Something went wrong");
}
