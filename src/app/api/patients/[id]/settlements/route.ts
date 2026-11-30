import { handler, parseBody } from "@/lib/server/http";
import { paymentSchema } from "@/lib/schemas";

export const dynamic = "force-dynamic";

/** سداد على الرصيد العام للمريض (غير مرتبط بزيارة) */
export const POST = handler<{ id: string }>(async ({ req, repo, actor, params }) =>
  repo.addSettlement(actor, params.id, await parseBody(req, paymentSchema)),
);

/** سجل دفعات السداد العام لهذا المريض، من الأحدث للأقدم */
export const GET = handler<{ id: string }>(async ({ repo, params }) => repo.listSettlements(params.id));
