// مساعد مشترك لكل مسارات /api/platform: يتحقق من مفتاح المنصة السرّي
// (PLATFORM_ADMIN_SECRET) المرسل في ترويسة x-platform-secret. ليس مسارًا
// (لا يُصدّر GET/POST)، لذلك Next.js لا يتعامل معه كـ route.
import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseMode } from "@/lib/data/supabase/env";

export function checkPlatformAccess(req: NextRequest): NextResponse | null {
  if (!isSupabaseMode()) {
    return NextResponse.json({ error: { message: "غير متاح إلا مع DATA_SOURCE=supabase" } }, { status: 400 });
  }
  const secret = process.env.PLATFORM_ADMIN_SECRET;
  if (!secret) {
    return NextResponse.json({ error: { message: "لم يُضبط PLATFORM_ADMIN_SECRET في متغيرات البيئة" } }, { status: 500 });
  }
  const given = req.headers.get("x-platform-secret");
  if (!given || given !== secret) {
    return NextResponse.json({ error: { message: "مفتاح المنصة غير صحيح" } }, { status: 403 });
  }
  return null;
}
