import { requireEditor } from "@/lib/auth/require-editor";
import { getDraftRebuildStatus } from "@/lib/magazine/rebuild-queue";

export const dynamic = "force-dynamic";

export async function GET() {
  await requireEditor();
  return Response.json({ state: await getDraftRebuildStatus() });
}
