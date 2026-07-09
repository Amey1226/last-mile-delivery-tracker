import { z } from "zod";
import { handleError, ok } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";

const areaSchema = z.object({
  name: z.string().trim().min(2),
  pincode: z.string().trim().min(4).max(10),
  zoneId: z.string().min(1),
});

// Admin: map a new area/pincode to a zone.
export async function POST(request: Request) {
  try {
    await requireAuth("ADMIN");
    const body = areaSchema.parse(await request.json());
    const area = await prisma.area.create({ data: body, include: { zone: true } });
    return ok(area, 201);
  } catch (e) {
    return handleError(e);
  }
}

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
