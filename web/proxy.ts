import { NextRequest, NextResponse } from 'next/server';

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Public routes
  const publicRoutes = ['/login', '/signup', '/.well-known', '/theater-demo'];
  const publicApi = ['/api/auth', '/a2a/rpc', '/api/inngest'];
  const isLanding = pathname === '/';
  const isPublic =
    isLanding ||
    publicRoutes.some((r) => pathname.startsWith(r)) ||
    publicApi.some((r) => pathname.startsWith(r));

  if (isPublic) return NextResponse.next();

  // Step D batch-2 S4 (+ R7 follow-up): friendly format check on the Better
  // Auth session cookie shape (`<value>.<hmacSig>`). Real authentication is
  // performed by `requireSession()` at the route layer (which validates the
  // HMAC and the DB-backed session row). The check here is NOT a security
  // boundary — an attacker can trivially craft `aaaaaaaa.bbbbbbbb` to pass
  // it. Its only value is producing a clean redirect-to-login when the
  // cookie is obviously garbage (cleared session, paste error, etc.) instead
  // of letting a malformed cookie reach the route layer. Kept edge-runtime-
  // safe (no `auth.api.getSession` call).
  //
  // 2026-05-18 deploy fix: in production over HTTPS, Better Auth sets the
  // cookie with the `__Secure-` prefix (browser security requirement).
  // Without checking both names, every request to an app page in prod gets
  // redirected to /login even with a valid session.
  const sessionCookie =
    req.cookies.get('better-auth.session_token') ??
    req.cookies.get('__Secure-better-auth.session_token');
  const cookieValue = sessionCookie?.value ?? '';
  const dotIdx = cookieValue.indexOf('.');
  const looksSigned =
    dotIdx > 0 &&
    dotIdx < cookieValue.length - 1 &&
    cookieValue.slice(0, dotIdx).length >= 8 &&
    cookieValue.slice(dotIdx + 1).length >= 8;

  if (!sessionCookie || !looksSigned) {
    const loginUrl = new URL('/login', req.url);
    loginUrl.searchParams.set('next', pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.png$|.*\\.svg$).*)'],
};
