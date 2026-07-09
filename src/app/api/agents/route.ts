import { handleError, ok } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";

// Agent roster with zone + status — for the admin assignment UI.
export async function GET() {
  try {
    await requireAuth("ADMIN");
    const agents = await prisma.agent.findMany({
      include: {
        user: { select: { id: true, name: true, email: true, phone: true } },
        currentZone: { select: { id: true, name: true, code: true } },
      },
      orderBy: { user: { name: "asc" } },
    });
    return ok(agents);
  } catch (e) {
    return handleError(e);
  }
}
