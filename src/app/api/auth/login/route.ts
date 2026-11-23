import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { getRepository } from "@/lib/data";
import { fail, ok, parseBody } from "@/lib/server/http";
import { SESSION_COOKIE, SESSION_MAX_AGE, signSession } from "@/lib/server/session-token";
import { loginSchema } from "@/lib/schemas";
import { isSupabaseMode } from "@/lib/data/supabase/env";
import { createSupabaseServerClient } from "@/lib/data/supabase/server-client";
import { usernameToEmail } from "@/lib/data/supabase/admin-client";
import { AppError } from "@/lib/data/repository";

export const dynamic = "force-dynamic";

async function loginSupabase(username: string, password: string) {
  const client = await createSupabaseServerClient();
  const { data, error } = await client.auth.signInWithPassword({ email: usernameToEmail(username), password });
  if (error || !data.user) throw new AppError("UNAUTHORIZED", "اسم المستخدم أو كلمة المرور غير صحيحة");
  const { data: profile } = await client.from("profiles").select("*").eq("id", data.user.id).maybeSingle();
  if (!profile || !profile.is_active) {
    await client.auth.signOut();
    throw new AppError("FORBIDDEN", "هذا الحساب موقوف، تواصل مع مدير العيادة");
  }
  return { id: profile.id, name: profile.full_name, username: profile.username, role: profile.role, active: profile.is_active };
}

export async function POST(req: NextRequest) {
  try {
    const { username, password } = await parseBody(req, loginSchema);

    if (isSupabaseMode()) {
      const user = await loginSupabase(username, password);
      return ok(user);
    }

    const user = await getRepository().authenticate(username, password);
    const token = await signSession({ uid: user.id, role: user.role, name: user.name });
    (await cookies()).set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: SESSION_MAX_AGE,
    });
    return ok(user);
  } catch (e) {
    return fail(e);
  }
}
