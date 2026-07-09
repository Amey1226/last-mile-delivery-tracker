import { handleError, ok } from "@/lib/api";
import { requireAuth } from "@/lib/auth";

export async function GET() {
  try {
    const session = await requireAuth();
    return ok(session);
  } catch (e) {
    return handleError(e);
  }
}
