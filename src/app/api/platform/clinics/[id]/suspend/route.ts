// إيقاف/تفعيل عيادة بالكامل: يعطّل أو يفعّل كل حسابات المستخدمين (profiles) التابعة
// لها، فيُمنعون أو يُسمح لهم بتسجيل الدخول فورًا (نفس فحص is_active في middleware).
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/data/supabase/admin-client";
import { checkPlatformAccess } from "../../../_auth";

const schema = z.object({ active: z.boolean() });

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const denied = checkPlatformAccess(req);
  if (denied) return denied;

  const { id } = await context.params;
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: { message: "بيانات غير صحيحة" } }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const { error } = await admin.from("profiles").update({ is_active: parsed.data.active }).eq("clinic_id", id);
  if (error) {
    return NextResponse.json({ error: { message: error.message } }, { status: 500 });
  }

  return NextResponse.json({ data: { active: parsed.data.active } });
}
