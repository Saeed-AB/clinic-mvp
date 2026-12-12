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
const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("clinic"),
    id: id.nullable(),
    doctors: z.array(id),
    values: z.object({
      name,
      description: z.string().max(500),
      doctor_required: flag,
      visible: flag,
      is_active: flag,
      entry_fee_service_id: id.nullable(),
    }),
  }),
  z.object({ action: z.literal("scope"), id, all: flag, units: z.array(id) }),
  z.object({
    action: z.literal("directory"),
    values: z.object({
      city: z.string().max(100),
      area: z.string().max(100),
      map_url: z.string().url().startsWith("https://").nullable(),
      slug: z
        .string()
        .regex(/^[a-z0-9][a-z0-9-]{1,62}$/)
        .nullable(),
      published: flag,
    }),
  }),
  z.object({
    action: z.literal("doctor"),
    id,
    visible: flag,
    bio: z.string().max(500),
    photo: z.string().max(710000).optional(),
    remove: flag,
  }),
  z.object({
    action: z.literal("weekly"),
    values: z.object({ ...span, clinic_id: id, weekday: z.number().int().min(0).max(6) }),
  }),
  z.object({
    action: z.literal("exception"),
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
  if (!["weekly", "exception", "cancel"].includes(x.action) && actor.role !== "admin")
    throw new AppError("FORBIDDEN", "للمدير فقط");
  const db: SupabaseClient = await createSupabaseServerClient();
  const { data: c } = await db.from("centers").select("id").single();
  if (!c) throw new AppError("FORBIDDEN", "المركز غير متاح");
  let res;
  switch (x.action) {
    case "clinic":
      res = await db.rpc("save_department", { p_id: x.id, p_values: x.values, p_doctors: x.doctors });
      break;
    case "scope":
      res = await db.rpc("service_scope", { p_service: x.id, p_all: x.all, p_units: x.units });
      break;
    case "directory":
      res = await db.from("centers").update(x.values).eq("id", c.id).select("id").single();
      break;
    case "doctor": {
      let photo: string | null | undefined = x.remove ? null : undefined;
      if (x.photo) {
        const bytes = Buffer.from(x.photo, "base64");
        if (bytes.toString("ascii", 0, 4) !== "RIFF" || bytes.toString("ascii", 8, 12) !== "WEBP" || bytes.length > 524288)
          throw new AppError("VALIDATION", "الصورة غير صالحة");
        photo = c.id + "/" + crypto.randomUUID() + ".webp";
        const upload = await db.storage.from("doctor-photos").upload(photo, bytes, { contentType: "image/webp" });
        if (upload.error) throw new AppError("VALIDATION", "تعذّر رفع الصورة");
      }
      const old = await db.from("doctors").select("photo").eq("id", x.id).single();
      res = await db.from("doctors").update({ bio: x.bio, visible: x.visible, photo }).eq("id", x.id).select("id").single();
      const stale = res.error ? photo : photo !== undefined ? old.data?.photo : null;
      if (stale) await db.storage.from("doctor-photos").remove([stale]);
      break;
    }
    case "weekly":
    case "exception":
      res = await db.from(x.action === "weekly" ? "schedules" : "schedule_exceptions").insert({ ...x.values, center_id: c.id });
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
