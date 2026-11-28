// عميل بمفتاح الخدمة (service role) — للخادم فقط، ولمسارات محددة حسب التصميم:
// إنشاء مستخدم جديد، إعادة تعيين كلمة المرور (Admin API)، وكل مسارات لوحة المنصة
// الداخلية src/app/api/platform/* (تزويد عيادة جديدة، سرد العملاء، إيقاف/تفعيل
// عيادة، إعادة تعيين كلمة مرورها) لأنها تتجاوز حدود RLS لعيادة واحدة.
// لا يوضع أبدًا في متغير NEXT_PUBLIC_*.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { supabaseServiceRoleKey, supabaseUrl } from "./env";

export function createSupabaseAdminClient(): SupabaseClient<Database> {
  return createClient<Database>(supabaseUrl(), supabaseServiceRoleKey(), {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

/** يولّد كلمة مرور مؤقتة بسيطة تُعرض للمدير مرة واحدة */
export function generateTemporaryPassword(): string {
  return `${Math.random().toString(36).slice(2, 6)}${Math.floor(1000 + Math.random() * 9000)}`;
}

export const INTERNAL_EMAIL_DOMAIN = "clinic.internal";

export function usernameToEmail(username: string): string {
  return `${username.trim().toLowerCase()}@${INTERNAL_EMAIL_DOMAIN}`;
}
