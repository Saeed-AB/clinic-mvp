import type { SupabaseClient } from "@supabase/supabase-js";
import { MockRepository } from "./mock/mock-repository";
import type { Repository } from "./repository";
import type { Database } from "./supabase/database.types";
import { SupabaseRepository } from "./supabase/supabase-repository";

let mockInstance: Repository | null = null;

/**
 * نقطة التبديل الوحيدة: DATA_SOURCE=mock (افتراضي) أو supabase.
 * مع Supabase، يجب تمرير عميل الطلب الحالي (يحمل جلسة المستخدم) لتُطبَّق سياسات RLS بشكل صحيح —
 * يُبنى هذا العميل مرة واحدة لكل طلب في lib/server/http.ts ويُمرَّر هنا.
 */
export function getRepository(supabaseClient?: SupabaseClient<Database>): Repository {
  const source = process.env.DATA_SOURCE ?? "mock";
  if (source === "mock") {
    if (mockInstance) return mockInstance;
    mockInstance = new MockRepository();
    return mockInstance;
  }
  if (source === "supabase") {
    if (!supabaseClient) throw new Error("SupabaseRepository يحتاج عميل Supabase مرتبط بالطلب الحالي");
    // دائمًا نسخة جديدة: كل Repository هنا يحمل ذاكرة تخزين مؤقت (lookups) خاصة بطلب واحد فقط.
    return new SupabaseRepository(supabaseClient);
  }
  throw new Error(`مصدر البيانات "${source}" غير معروف. استخدم DATA_SOURCE=mock أو supabase`);
}
