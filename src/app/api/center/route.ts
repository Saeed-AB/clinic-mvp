import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/data/supabase/server-client";
import { handler } from "@/lib/server/http";
import { AppError } from "@/lib/data/repository";
import { isSupabaseMode } from "@/lib/data/supabase/env";
const id = z.string().uuid(),
  flag = z.boolean(),
  name = z.string().trim().min(1).max(150);
const span = {
  clinic_id: id.nullable(),
  doctor_id: id.nullable(),
  starts: z.number().int().min(0).max(1439),
  ends: z.number().int().min(0).max(1440),
};
const weeklyPeriod = z.object({
  starts: span.starts, ends: span.ends, doctor_id: id, weekday: z.number().int().min(0).max(6),
});
const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("clinic"),
    id: id.nullable(),
    doctors: z.array(id),
    services: z.array(id),
    values: z.object({
      name,
      description: z.string().max(500),
      doctor_required: flag,
      visible: flag,
      is_active: flag,
      entry_fee_service_id: id.nullable(),
    }),
  }),
  z.object({
    action: z.literal("clinic-week"),
    clinic_id: id,
    values: z.array(weeklyPeriod.extend({ id: id.optional() }).refine(v => v.starts !== v.ends)).min(1),
  }),
  z.object({
    action: z.literal("weekly"),
    id: id.optional(),
    values: z
      .array(
        z
          .object({ ...span, clinic_id: id, doctor_id: id, weekday: z.number().int().min(0).max(6) })
          .refine((v) => v.starts !== v.ends),
      )
      .min(1)
      .max(84),
  }),
  z.object({
    action: z.literal("exception"),
    id: id.optional(),
    values: z.object({
      ...span,
      day: z.string().date(),
      reason: z.string().max(250),
      kind: z.enum(["closed", "absent", "extra"]),
    }),
  }),
  z.object({ action: z.literal("cancel"), id, weekly: flag }),
]);
export const POST = handler(async ({ actor, req }) => {
  const parsed = schema.safeParse(await req.json());
  if (!parsed.success || !isSupabaseMode()) throw new AppError("VALIDATION", "راجع الحقول والرابط العام");
  const x = parsed.data;
  if (!["weekly", "clinic-week", "exception", "cancel"].includes(x.action) && actor.role !== "admin")
    throw new AppError("FORBIDDEN", "للمدير فقط");
  const db: SupabaseClient = await createSupabaseServerClient();
  const { data: c } = await db.from("centers").select("id").single();
  if (!c) throw new AppError("FORBIDDEN", "المركز غير متاح");
  let res;
  switch (x.action) {
    case "clinic":
      res = await db.rpc("save_clinic_catalog", { p_services: x.services, p_id: x.id, p_values: x.values, p_doctors: x.doctors });
      break;
    case "clinic-week": {
      const ids = x.values.flatMap(v => v.id ? [v.id] : []);
      if (ids.length) {
        const { data: current, error } = await db.from("schedules").select("id")
          .eq("center_id", c.id).eq("clinic_id", x.clinic_id).in("id", ids);
        if (error || current?.length !== ids.length)
          throw new AppError("CONFLICT", "تعذر التحقق من فترات العيادة، حدّث الجدول وحاول مجددًا");
      }
      // One statement for the entire edit. The server assigns identifiers for new periods.
      res = await db.from("schedules").upsert(x.values.map(v => ({
        ...v, id: v.id ?? crypto.randomUUID(), center_id: c.id, clinic_id: x.clinic_id,
      })), { onConflict: "id" });
      break;
    }
    case "weekly":
      if (x.id && x.values.length !== 1) throw new AppError("VALIDATION", "اختر فترة واحدة للتعديل");
      res = x.id
        ? await db.from("schedules").update(x.values[0]).eq("center_id", c.id).eq("id", x.id).select("id").single()
        : await db.from("schedules").insert(x.values.map((v) => ({ ...v, center_id: c.id })));
      break;
    case "exception":
      if (x.values.starts === x.values.ends) throw new AppError("VALIDATION", "حدّد وقتين مختلفين");
      res = x.id
        ? await db.from("schedule_exceptions").update(x.values).eq("center_id", c.id).eq("id", x.id).select("id").single()
        : await db.from("schedule_exceptions").insert({ ...x.values, center_id: c.id });
      break;
    case "cancel":
      res = await db
        .from(x.weekly ? "schedules" : "schedule_exceptions")
        .delete()
        .eq("id", x.id)
        .select("id")
        .single();
  }
  if (res.error)
    throw new AppError(
      "VALIDATION",
      res.error.code === "23505"
        ? "الاسم أو الرابط مستخدم مسبقاً"
        : res.error.code === "P0001"
          ? res.error.message
          : "تعذّر الحفظ، راجع الحقول والصلاحيات",
    );
  return true;
});
