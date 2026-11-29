import { handler, parseBody } from "@/lib/server/http";
import { reorderVisitSchema } from "@/lib/schemas";

export const dynamic = "force-dynamic";

export const POST = handler<{ id: string }>(
  async ({ req, repo, actor, params }) => {
    const { prevVisitId, nextVisitId } = await parseBody(req, reorderVisitSchema);
    return repo.reorderVisit(actor, params.id, prevVisitId, nextVisitId);
  },
  { action: "visit.reorder" },
);
