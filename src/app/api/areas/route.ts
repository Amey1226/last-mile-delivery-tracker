import { handleError, ok } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";

// Areas with their zones — used by the create-order form (any logged-in user).
export async function GET() {
  try {
    await requireAuth();
    const areas = await prisma.area.findMany({
      include: { zone: { select: { id: true, name: true, code: true } } },
      orderBy: [{ zone: { code: "asc" } }, { name: "asc" }],
    });
    return ok(areas);
  } catch (e) {
    return handleError(e);
  }
}
