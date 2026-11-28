// مسار داخلي خاص بصاحب المنصة فقط (ليس لعملاء النظام): إنشاء عيادة جديدة (tenant)
// وأول حساب admin لها. محمي بمفتاح منصة سرّي (PLATFORM_ADMIN_SECRET) منفصل تمامًا
// عن نظام تسجيل الدخول العادي RLS/الجلسات. يستخدم عميل service role (admin-client.ts)
// لأنه يتجاوز نطاق العيادة الواحدة الذي يفرضه RLS على كل حساب عادي.
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createSupabaseAdminClient, generateTemporaryPassword, usernameToEmail } from "@/lib/data/supabase/admin-client";
import { isSupabaseMode } from "@/lib/data/supabase/env";

const schema = z.object({
  secret: z.string().min(1),
  clinicName: z.string().trim().min(2, "اسم العيادة قصير جدًا").max(200),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, "اسم المستخدم 3 أحرف على الأقل")
    .max(40)
    .regex(/^[a-z0-9._-]+$/, "اسم المستخدم بحروف/أرقام إنجليزية فقط (بدون مسافات)"),
});

export async function POST(req: NextRequest) {
  if (!isSupabaseMode()) {
    return NextResponse.json({ error: { message: "غير متاح إلا مع DATA_SOURCE=supabase" } }, { status: 400 });
  }
  const secret = process.env.PLATFORM_ADMIN_SECRET;
  if (!secret) {
    return NextResponse.json({ error: { message: "لم يُضبط PLATFORM_ADMIN_SECRET في متغيرات البيئة" } }, { status: 500 });
  }

  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: { message: parsed.error.issues[0]?.message ?? "بيانات غير صحيحة" } }, { status: 400 });
  }
  if (parsed.data.secret !== secret) {
    return NextResponse.json({ error: { message: "مفتاح المنصة غير صحيح" } }, { status: 403 });
  }

  const { clinicName, username } = parsed.data;
  const admin = createSupabaseAdminClient();

  // 1) عيادة جديدة فارغة — تملأ بياناتها من الإعدادات بعد أول دخول
  const { data: clinic, error: clinicErr } = await admin
    .from("clinics")
    .insert({ name: clinicName, address: "", phone: "", base_currency: "YER", file_number_start: 1001, next_file_number: 1001, next_visit_no: 1 })
    .select("*")
    .single();
  if (clinicErr || !clinic) {
    return NextResponse.json({ error: { message: clinicErr?.message ?? "تعذّر إنشاء العيادة" } }, { status: 500 });
  }

  // 2) أول حساب admin لهذه العيادة
  const temporaryPassword = generateTemporaryPassword();
  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email: usernameToEmail(username),
    password: temporaryPassword,
    email_confirm: true,
  });
  if (createErr || !created?.user) {
    // تراجع: احذف العيادة التي أُنشئت للتو حتى لا تبقى يتيمة بلا مستخدم
    await admin.from("clinics").delete().eq("id", clinic.id);
    const taken = createErr?.message?.toLowerCase().includes("already") || createErr?.message?.toLowerCase().includes("registered");
    return NextResponse.json({ error: { message: taken ? "اسم المستخدم مستخدم مسبقًا في عيادة أخرى — جرّب اسمًا آخر" : (createErr?.message ?? "تعذّر إنشاء الحساب") } }, { status: 409 });
  }

  const { error: profileErr } = await admin
    .from("profiles")
    .insert({ id: created.user.id, clinic_id: clinic.id, full_name: "", username, role: "admin", is_active: true });
  if (profileErr) {
    // تراجع كامل: احذف المستخدم والعيادة
    await admin.auth.admin.deleteUser(created.user.id);
    await admin.from("clinics").delete().eq("id", clinic.id);
    return NextResponse.json({ error: { message: profileErr.message } }, { status: 500 });
  }

  return NextResponse.json({ data: { clinicId: clinic.id, clinicName, username, temporaryPassword } });
}
