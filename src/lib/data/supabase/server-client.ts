// عميل Supabase لكل طلب على الخادم (Route Handlers)، يحمل جلسة المستخدم (JWT)
// عبر الكوكيز، فتُطبَّق سياسات RLS على المستخدم الفعّال نفسه.

import { cookies } from "next/headers";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { supabaseAnonKey, supabaseUrl } from "./env";

export async function createSupabaseServerClient(): Promise<SupabaseClient<Database>> {
  const store = await cookies();
  return createServerClient<Database>(supabaseUrl(), supabaseAnonKey(), {
    cookies: {
      getAll() {
        return store.getAll();
      },
      setAll(list: { name: string; value: string; options?: CookieOptions }[]) {
        // قد تفشل الكتابة من Server Component (مقروء فقط)؛ middleware يتولى تحديث الجلسة هناك.
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // متوقع من بيئة قراءة فقط
        }
      },
    },
  });
}
