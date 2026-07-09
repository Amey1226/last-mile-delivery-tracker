import { z } from "zod";
import { handleError, ok } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";

const zoneSchema = z.object({
  name: z.string().trim().min(2),
  code: z.string().trim().min(2).max(10).toUpperCase(),
});

export async function GET() {
  try {
    await requireAuth();
    const zones = await prisma.zone.findMany({
      include: { _count: { select: { areas: true, agents: true } } },
      orderBy: { code: "asc" },
    });
    return ok(zones);
  } catch (e) {
    return handleError(e);
  }
}

export async function POST(request: Request) {
  try {
    await requireAuth("ADMIN");
    const body = zoneSchema.parse(await request.json());
    const zone = await prisma.zone.create({ data: body });
    return ok(zone, 201);
  } catch (e) {
    return handleError(e);
  }
}
