import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { handler, parseBody } from "@/lib/server/http";
import { AppError } from "@/lib/data/repository";
import { createSupabaseServerClient } from "@/lib/data/supabase/server-client";
import { directSchema } from "@/lib/direct";
export const GET = handler(async ({ search }) => {
  const date = z.string().date().safeParse(search.get("date"));
  if (!date.success) throw new AppError("VALIDATION", "التاريخ غير صالح");
  const db: SupabaseClient = await createSupabaseServerClient();
  const rows = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await db
      .from("direct_services")
      .select("*")
      .eq("service_day", date.data)
      .order("created_at", { ascending: false })
      .order("id")
      .range(offset, offset + 499);
    if (error) throw new AppError("VALIDATION", "تعذّر تحميل خدمات اليوم");
    rows.push(...data);
    if (data.length < 500) return rows;
  }
});
export const POST = handler(async ({ req, actor }) => {
  const payload = await parseBody(req, directSchema);
  if (payload.id && actor.role !== "admin") throw new AppError("FORBIDDEN", "التعديل والإلغاء للمدير فقط");
  const db: SupabaseClient = await createSupabaseServerClient();
  const { data, error } = await db.rpc("save_direct_service", { payload });
  if (error) throw new AppError("VALIDATION", error.code === "P0001" ? error.message : "تعذّر حفظ العملية، راجع المبالغ والحقول");
  return data;
});
