// يحمي الصفحات: غير المسجل يذهب لصفحة الدخول، والمسجل لا يصل لصفحات المدير.
// يعمل على Edge، لذلك لا يستورد أي شيء من طبقة البيانات أو من lib/data/supabase (عميل الخدمة خاصةً).

import { NextResponse, type NextRequest } from "next/server";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { SESSION_COOKIE, verifySession } from "@/lib/server/session-token";

const ADMIN_PAGES = ["/settings", "/import"];
const isSupabaseMode = () => (process.env.DATA_SOURCE ?? "mock") === "supabase";

function denyOrRedirect(req: NextRequest, role: "admin" | "receptionist", res: NextResponse) {
  const { pathname } = req.nextUrl;
  if (role !== "admin" && ADMIN_PAGES.some((p) => pathname.startsWith(p))) {
    const url = new URL("/dashboard", req.url);
    url.searchParams.set("denied", "1");
    return NextResponse.redirect(url);
  }
  return res;
}

async function middlewareSupabase(req: NextRequest) {
  const { pathname } = req.nextUrl;
  let response = NextResponse.next({ request: req });

  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll() {
        return req.cookies.getAll();
      },
      setAll(list: { name: string; value: string; options?: CookieOptions }[]) {
        for (const { name, value } of list) req.cookies.set(name, value);
        response = NextResponse.next({ request: req });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
      },
    },
  });

  const { data } = await supabase.auth.getUser();
  const user = data.user;

  if (pathname === "/login") {
    if (user) return NextResponse.redirect(new URL("/dashboard", req.url));
    return response;
  }

  if (!user) {
    const url = new URL("/login", req.url);
    if (pathname !== "/") url.searchParams.set("next", pathname + req.nextUrl.search);
    return NextResponse.redirect(url);
  }

  const { data: profile } = await supabase.from("profiles").select("role, is_active").eq("id", user.id).maybeSingle();
  if (!profile || !profile.is_active) {
    await supabase.auth.signOut();
    return NextResponse.redirect(new URL("/login", req.url));
  }

  return denyOrRedirect(req, profile.role, response);
}

function middlewareMock(req: NextRequest) {
  const { pathname } = req.nextUrl;
  return verifySession(req.cookies.get(SESSION_COOKIE)?.value).then((session) => {
    if (pathname === "/login") {
      if (session) return NextResponse.redirect(new URL("/dashboard", req.url));
      return NextResponse.next();
    }
    if (!session) {
      const url = new URL("/login", req.url);
      if (pathname !== "/") url.searchParams.set("next", pathname + req.nextUrl.search);
      return NextResponse.redirect(url);
    }
    return denyOrRedirect(req, session.role, NextResponse.next());
  });
}

export async function middleware(req: NextRequest) {
  if (["/", "/admin"].includes(req.nextUrl.pathname) || req.nextUrl.pathname.startsWith("/c/")) return NextResponse.next();
  return isSupabaseMode() ? middlewareSupabase(req) : middlewareMock(req);
}

export const config = {
  // /platform مستثناة: لوحة داخلية لصاحب المنصة فقط، محمية بـ PLATFORM_ADMIN_SECRET
  // الخاص بها (لا بجلسة تسجيل الدخول العادية)، تُستخدم قبل وجود أي عيادة/مستخدم.
  matcher: ["/((?!api|platform|_next/static|_next/image|favicon.ico|icon.svg|robots.txt).*)"],
};
