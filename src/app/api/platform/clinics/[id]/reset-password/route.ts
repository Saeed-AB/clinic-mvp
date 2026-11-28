// إعادة تعيين كلمة مرور حساب admin الأول للعيادة — نفس آلية resetPassword في
// supabase-repository.ts لكن عبر مفتاح المنصة بدل جلسة مدير مسجّل دخوله.
import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseAdminClient, generateTemporaryPassword } from "@/lib/data/supabase/admin-client";
import { checkPlatformAccess } from "../../../_auth";

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const denied = checkPlatformAccess(req);
  if (denied) return denied;

  const { id } = await context.params;
  const admin = createSupabaseAdminClient();

  const { data: profile, error: findErr } = await admin
    .from("profiles")
    .select("id, username")
    .eq("clinic_id", id)
    .eq("role", "admin")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (findErr || !profile) {
    return NextResponse.json({ error: { message: "تعذّر إيجاد حساب المدير لهذه العيادة" } }, { status: 404 });
  }

  const temporaryPassword = generateTemporaryPassword();
  const { error } = await admin.auth.admin.updateUserById(profile.id, { password: temporaryPassword });
  if (error) {
    return NextResponse.json({ error: { message: error.message } }, { status: 500 });
  }

  return NextResponse.json({ data: { username: profile.username, temporaryPassword } });
}
