import { cookies } from "next/headers";
import { ok } from "@/lib/server/http";
import { SESSION_COOKIE } from "@/lib/server/session-token";
import { isSupabaseMode } from "@/lib/data/supabase/env";
import { createSupabaseServerClient } from "@/lib/data/supabase/server-client";

export const dynamic = "force-dynamic";

export async function POST() {
  if (isSupabaseMode()) {
    const client = await createSupabaseServerClient();
    await client.auth.signOut();
    return ok({ loggedOut: true });
  }
  (await cookies()).delete(SESSION_COOKIE);
  return ok({ loggedOut: true });
}
