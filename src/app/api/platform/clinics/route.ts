// لوحة المنصة الداخلية: سرد كل العيادات (tenants) مع أول حساب admin لكل واحدة.
// محمي بمفتاح المنصة السرّي عبر ترويسة x-platform-secret (راجع ../_auth).
import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseAdminClient } from "@/lib/data/supabase/admin-client";
import { checkPlatformAccess } from "../_auth";

export async function GET(req: NextRequest) {
  const denied = checkPlatformAccess(req);
  if (denied) return denied;

  const admin = createSupabaseAdminClient();
  const [{ data: clinics, error: clinicsErr }, { data: admins, error: adminsErr }] = await Promise.all([
    admin.from("centers").select("id, name, created_at").order("created_at", { ascending: false }),
    admin
      .from("profiles")
      .select("id, center_id, full_name, username, is_active, created_at")
      .eq("role", "admin")
      .order("created_at", { ascending: true }),
  ]);
  if (clinicsErr || adminsErr) {
    return NextResponse.json(
      { error: { message: clinicsErr?.message ?? adminsErr?.message ?? "تعذّر تحميل العملاء" } },
      { status: 500 },
    );
  }

  // أول حساب admin أُنشئ لكل عيادة (نفس الحساب الذي يُنشأ عند التزويد)
  const firstAdminByClinic = new Map<string, (typeof admins)[number]>();
  for (const p of admins ?? []) {
    if (!firstAdminByClinic.has(p.center_id)) firstAdminByClinic.set(p.center_id, p);
  }

  const data = (clinics ?? []).map((c) => {
    const admin = firstAdminByClinic.get(c.id);
    return {
      id: c.id,
      clinicName: c.name,
      createdAt: c.created_at,
      clientName: admin?.full_name ?? "",
      username: admin?.username ?? "",
      isActive: admin?.is_active ?? false,
    };
  });

  return NextResponse.json({ data });
}
