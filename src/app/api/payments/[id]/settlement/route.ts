import { handler, parseBody } from "@/lib/server/http";
import { settlementEditSchema } from "@/lib/schemas";

export const dynamic = "force-dynamic";

/** تعديل بيانات دفعة سداد عام غير ملغاة (المبلغ/طريقة الدفع/السند/الملاحظة) */
export const PATCH = handler<{ id: string }>(
  async ({ req, repo, actor, params }) => repo.editSettlement(actor, params.id, await parseBody(req, settlementEditSchema)),
  { action: "settlement.edit" },
);
