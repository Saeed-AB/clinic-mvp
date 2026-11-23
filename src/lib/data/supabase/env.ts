// قراءة متغيرات بيئة Supabase في مكان واحد، مع رسائل خطأ واضحة إن نُسيت.

export function supabaseUrl(): string {
  const v = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!v) throw new Error("NEXT_PUBLIC_SUPABASE_URL غير مُعرّف");
  return v;
}

export function supabaseAnonKey(): string {
  const v = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!v) throw new Error("NEXT_PUBLIC_SUPABASE_ANON_KEY غير مُعرّف");
  return v;
}

export function supabaseServiceRoleKey(): string {
  const v = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!v) throw new Error("SUPABASE_SERVICE_ROLE_KEY غير مُعرّف (سرّي، للخادم فقط)");
  return v;
}

export function isSupabaseMode(): boolean {
  return (process.env.DATA_SOURCE ?? "mock") === "supabase";
}
