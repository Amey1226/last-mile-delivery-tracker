import { z } from "zod";
import { prisma } from "@/lib/db";
import { fail, handleError, ok } from "@/lib/api";
import { hashPassword, setSessionCookie } from "@/lib/auth";

const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters"),
  email: z.email("Invalid email address").toLowerCase(),
  password: z.string().min(8, "Password must be at least 8 characters"),
  phone: z.string().trim().min(7).max(16).optional(),
});

// Public self-registration always creates a CUSTOMER. Agents and admins are
// provisioned by an admin (or the seed) — never via this endpoint.
export async function POST(request: Request) {
  try {
    const body = registerSchema.parse(await request.json());

    const existing = await prisma.user.findUnique({ where: { email: body.email } });
    if (existing) {
      return fail(409, "EMAIL_TAKEN", "An account with this email already exists");
    }

    const user = await prisma.user.create({
      data: {
        name: body.name,
        email: body.email,
        passwordHash: await hashPassword(body.password),
        role: "CUSTOMER",
        phone: body.phone,
      },
      select: { id: true, name: true, email: true, role: true, phone: true, createdAt: true },
    });

    await setSessionCookie({ userId: user.id, role: user.role, name: user.name, email: user.email });
    return ok(user, 201);
  } catch (e) {
    return handleError(e);
  }
}
