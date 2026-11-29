import { handler, parseBody } from "@/lib/server/http";
import { moveVisitSchema } from "@/lib/schemas";

export const dynamic = "force-dynamic";

export const POST = handler<{ id: string }>(
  async ({ req, repo, actor, params }) => repo.moveVisit(actor, params.id, (await parseBody(req, moveVisitSchema)).direction),
  { action: "visit.reorder" },
);
