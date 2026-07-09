import { beforeAll, describe, expect, test } from "vitest";

beforeAll(() => {
  process.env.JWT_SECRET = "test-secret-at-least-32-characters-long!!";
});

import { signSession, verifySession, type SessionPayload } from "../src/lib/auth/tokens";

const payload: SessionPayload = {
  userId: "user-1",
  role: "CUSTOMER",
  name: "Aarav Sharma",
  email: "aarav@example.com",
};

describe("session tokens", () => {
  test("sign → verify roundtrip returns the payload", async () => {
    const token = await signSession(payload);
    const verified = await verifySession(token);
    expect(verified).toMatchObject(payload);
  });

  test("tampered token → null", async () => {
    const token = await signSession(payload);
    const [header, body, sig] = token.split(".");
    // Flip a character in the payload segment.
    const tampered = `${header}.${body.slice(0, -1)}${body.endsWith("A") ? "B" : "A"}.${sig}`;
    expect(await verifySession(tampered)).toBeNull();
  });

  test("garbage token → null", async () => {
    expect(await verifySession("not-a-jwt")).toBeNull();
    expect(await verifySession("")).toBeNull();
  });

  test("expired token → null", async () => {
    const token = await signSession(payload, { expiresInSeconds: -10 });
    expect(await verifySession(token)).toBeNull();
  });

  test("agent and admin roles survive the roundtrip", async () => {
    const agentToken = await signSession({ ...payload, role: "AGENT" });
    const adminToken = await signSession({ ...payload, role: "ADMIN" });
    expect((await verifySession(agentToken))?.role).toBe("AGENT");
    expect((await verifySession(adminToken))?.role).toBe("ADMIN");
  });
});
