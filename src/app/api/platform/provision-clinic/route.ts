// مسار داخلي خاص بصاحب المنصة فقط (ليس لعملاء النظام): إنشاء عيادة جديدة (tenant)
// وأول حساب admin لها. محمي بمفتاح منصة سرّي (PLATFORM_ADMIN_SECRET) عبر ترويسة
// x-platform-secret، منفصل تمامًا عن نظام تسجيل الدخول العادي RLS/الجلسات. يستخدم
// عميل service role (admin-client.ts) لأنه يتجاوز نطاق المركز الواحدة الذي يفرضه
// RLS على كل حساب عادي.
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createSupabaseAdminClient, generateTemporaryPassword, usernameToEmail } from "@/lib/data/supabase/admin-client";
import { checkPlatformAccess } from "../_auth";

const schema = z.object({
  clientName: z.string().trim().min(2, "اسم العميل قصير جدًا").max(200),
  clinicName: z.string().trim().min(2, "اسم المركز قصير جدًا").max(200),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, "اسم المستخدم 3 أحرف على الأقل")
    .max(40)
    .regex(/^[a-z0-9._-]+$/, "اسم المستخدم بحروف/أرقام إنجليزية فقط (بدون مسافات)"),
});

export async function POST(req: NextRequest) {
  const denied = checkPlatformAccess(req);
  if (denied) return denied;

  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: { message: parsed.error.issues[0]?.message ?? "بيانات غير صحيحة" } }, { status: 400 });
  }

  const { clientName, clinicName, username } = parsed.data;
  const admin = createSupabaseAdminClient();

  // 1) عيادة جديدة فارغة — تملأ بياناتها من الإعدادات بعد أول دخول
  const { data: clinic, error: clinicErr } = await admin
    .from("centers")
    .insert({
      name: clinicName,
      address: "",
      phone: "",
      base_currency: "YER",
      file_number_start: 1001,
      next_file_number: 1001,
      next_visit_no: 1,
    })
    .select("*")
    .single();
  if (clinicErr || !clinic) {
    return NextResponse.json({ error: { message: clinicErr?.message ?? "تعذّر إنشاء المركز" } }, { status: 500 });
  }

  // 2) أول حساب admin لهذه المركز
  const temporaryPassword = generateTemporaryPassword();
  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email: usernameToEmail(username),
    password: temporaryPassword,
    email_confirm: true,
  });
  if (createErr || !created?.user) {
    // تراجع: احذف المركز التي أُنشئت للتو حتى لا تبقى يتيمة بلا مستخدم
    await admin.from("centers").delete().eq("id", clinic.id);
    const taken =
      createErr?.message?.toLowerCase().includes("already") || createErr?.message?.toLowerCase().includes("registered");
    return NextResponse.json(
      {
        error: {
          message: taken ? "اسم المستخدم مستخدم مسبقًا في مركز آخر — جرّب اسمًا آخر" : (createErr?.message ?? "تعذّر إنشاء الحساب"),
        },
      },
      { status: 409 },
    );
  }

  const { error: profileErr } = await admin
    .from("profiles")
    .insert({ id: created.user.id, center_id: clinic.id, full_name: clientName, username, role: "admin", is_active: true });
  if (profileErr) {
    // تراجع كامل: احذف المستخدم والمركز
    await admin.auth.admin.deleteUser(created.user.id);
    await admin.from("centers").delete().eq("id", clinic.id);
    return NextResponse.json({ error: { message: profileErr.message } }, { status: 500 });
  }

  return NextResponse.json({ data: { clinicId: clinic.id, clinicName, clientName, username, temporaryPassword } });
}
