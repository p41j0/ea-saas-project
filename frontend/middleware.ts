import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const PUBLIC_ROUTES = ['/', '/ea', '/login', '/register', '/api'];
const ADMIN_ROUTES = ['/admin'];
const USER_ROUTES = ['/dashboard'];
const ADMIN_ROLES = ['admin', 'super_admin'];

/**
 * Ambil klaim dari JWT tanpa memverifikasi signature.
 * Ini HANYA gerbang tampilan: otoritas sebenarnya ada di backend
 * (requireRole pada rute /api/admin/*), jadi token palsu hanya menghasilkan
 * halaman admin yang kosong/ditolak saat memanggil API.
 */
function decodeClaims(token: string): { role?: string } | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(base64)) as { role?: string };
  } catch {
    return null;
  }
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get('token')?.value;

  // Allow public routes
  if (PUBLIC_ROUTES.some((route) => pathname === route || pathname.startsWith(route + '/'))) {
    return NextResponse.next();
  }

  // API routes are handled by backend auth
  if (pathname.startsWith('/api')) {
    return NextResponse.next();
  }

  // Protect user routes
  if (USER_ROUTES.some((route) => pathname.startsWith(route))) {
    if (!token) {
      return NextResponse.redirect(new URL('/', request.url));
    }
    return NextResponse.next();
  }

  // Protect admin routes
  if (ADMIN_ROUTES.some((route) => pathname.startsWith(route))) {
    if (!token) {
      return NextResponse.redirect(new URL('/', request.url));
    }
    const claims = decodeClaims(token);
    if (!claims || !ADMIN_ROLES.includes(claims.role ?? '')) {
      return NextResponse.redirect(new URL('/dashboard', request.url));
    }
    return NextResponse.next();
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};