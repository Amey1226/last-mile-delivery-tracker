import { z } from "zod";
import { prisma } from "@/lib/db";
import { fail, handleError, ok } from "@/lib/api";
import { setSessionCookie, verifyPassword } from "@/lib/auth";

const loginSchema = z.object({
  email: z.email("Invalid email address").toLowerCase(),
  password: z.string().min(1, "Password is required"),
});

export async function POST(request: Request) {
  try {
    const body = loginSchema.parse(await request.json());

    const user = await prisma.user.findUnique({ where: { email: body.email } });
    // Same error for unknown email and wrong password — don't leak which.
    if (!user || !(await verifyPassword(body.password, user.passwordHash))) {
      return fail(401, "INVALID_CREDENTIALS", "Incorrect email or password");
    }

    await setSessionCookie({ userId: user.id, role: user.role, name: user.name, email: user.email });
    return ok({ id: user.id, name: user.name, email: user.email, role: user.role });
  } catch (e) {
    return handleError(e);
  }
}
