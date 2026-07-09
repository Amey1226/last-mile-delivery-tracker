import { handleError, ok } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";

// Customer directory — for the admin create-order-on-behalf form.
export async function GET() {
  try {
    await requireAuth("ADMIN");
    const customers = await prisma.user.findMany({
      where: { role: "CUSTOMER" },
      select: { id: true, name: true, email: true, phone: true },
      orderBy: { name: "asc" },
    });
    return ok(customers);
  } catch (e) {
    return handleError(e);
  }
}
