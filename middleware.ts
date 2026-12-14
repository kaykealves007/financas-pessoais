import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/** Manda quem não está logado para /login e quem está logado para fora de /login */
function guard(request: NextRequest, logged: boolean, response: NextResponse) {
  const path = request.nextUrl.pathname;
  const isPublic = path.startsWith("/login") || path.startsWith("/auth") || path.startsWith("/api/test-reset") || path.startsWith("/api/agenda/");
  if (!logged && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }
  if (logged && path === "/login") {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    return NextResponse.redirect(url);
  }
  return response;
}

export async function middleware(request: NextRequest) {
  // Testes de ponta a ponta: login simulado por cookie (nunca na Vercel)
  if (process.env.E2E_MOCK === "1" && !process.env.VERCEL) {
    return guard(request, request.cookies.has("e2e-auth"), NextResponse.next({ request }));
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(list) {
          list.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();
  return guard(request, !!user, response);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|icon.svg|icon-|apple-icon|sw.js|offline.html).*)"],
};
