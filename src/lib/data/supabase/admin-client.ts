// عميل بمفتاح الخدمة (service role) — للخادم فقط، ولمسارات محددة حسب التصميم:
// إنشاء مستخدم جديد، إعادة تعيين كلمة المرور (Admin API)، وتزويد عيادة جديدة
// (src/app/api/platform/provision-clinic) لأنه يتجاوز حدود RLS لعيادة واحدة.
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
