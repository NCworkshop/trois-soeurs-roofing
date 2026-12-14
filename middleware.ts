import { NextResponse, type NextRequest } from "next/server";
import { BASE_PATH } from "./lib/base-path";
import { readSession, SESSION_COOKIE } from "./lib/session";

function appPath(pathname: string): string {
  if (pathname === BASE_PATH) {
    return "/";
  }

  if (pathname.startsWith(`${BASE_PATH}/`)) {
    return pathname.slice(BASE_PATH.length);
  }

  return pathname;
}

export async function middleware(request: NextRequest) {
  const pathname = appPath(request.nextUrl.pathname);
  const secret = process.env.SESSION_SECRET?.trim();
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const session = secret && token ? await readSession(token, secret) : null;

  if (pathname === "/login") {
    if (!session) {
      return NextResponse.next();
    }

    const destination = request.nextUrl.clone();
    destination.pathname = "/dashboard";
    destination.search = "";
    return NextResponse.redirect(destination);
  }

  if (!session) {
    const destination = request.nextUrl.clone();
    destination.pathname = "/login";
    destination.search = "";
    return NextResponse.redirect(destination);
  }

  if (pathname === "/") {
    const destination = request.nextUrl.clone();
    destination.pathname = "/dashboard";
    destination.search = "";
    return NextResponse.redirect(destination);
  }

  return NextResponse.next();
}

export const config = {
  // The negative-lookahead matcher does not cover "/" on its own.
  matcher: ["/", "/((?!_next/static|_next/image|.*(?:favicon(?:-16|-32)?\\.(?:ico|svg|png)|apple-touch-icon\\.png|apple-icon\\.png|icon\\.svg)).*)"],
};
