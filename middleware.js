/* Vercel Routing Middleware - the real gate. Runs on Vercel before a compiler page is sent:
   no valid Supabase login -> back to the hub's login popup, then on to the compiler.
   The hub (/) stays public. Needs SUPABASE_URL and SUPABASE_ANON_KEY in Vercel > Settings > Environment Variables. */
import { createServerClient } from '@supabase/ssr';
import { next } from '@vercel/edge';

export const config = {
  matcher: [
    '/playwright/:path*', '/typescript/:path*', '/java/:path*', '/selenium/:path*',
    '/appium/:path*', '/postman/:path*', '/rest-assured/:path*', '/sql/:path*', '/jmeter/:path*',
    '/python/:path*', '/deepeval/:path*', '/git/:path*', '/cicd/:path*', '/automation/:path*',
    '/dsa/:path*',
  ],
};

export function readCookies(header) {
  return (header || '').split(/;\s*/).filter(Boolean).map((c) => {
    const i = c.indexOf('=');
    if (i < 1) return null;
    const raw = c.slice(i + 1);
    let value = raw;
    try { value = decodeURIComponent(raw); } catch { /* keep raw if cookie value is not percent-encoded */ }
    return { name: c.slice(0, i), value };
  }).filter(Boolean);
}

export default async function middleware(request) {
  const url = new URL(request.url);
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_ANON_KEY) {
    /* Fail closed in production so missing Vercel env vars never expose gated pages;
       local/preview without env vars stays open to match empty auth/config.js. */
    if (process.env.VERCEL_ENV === 'production') {
      return new Response('Authentication service is not configured.', { status: 503 });
    }
    return next();
  }
  const setCookies = [];
  const supabase = createServerClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => readCookies(request.headers.get('cookie')),
      setAll: (list) => list.forEach(({ name, value, options }) => {
        const o = options || {};
        let c = `${name}=${encodeURIComponent(value)}; Path=${o.path || '/'}; SameSite=${o.sameSite || 'Lax'}`;
        if (o.maxAge !== undefined) c += `; Max-Age=${o.maxAge}`;
        if (o.secure !== false) c += '; Secure';
        setCookies.push(c);
      }),
    },
  });

  /* getUser() asks Supabase, so a forged or expired cookie does not get through */
  let user = null;
  try {
    const { data } = await supabase.auth.getUser();
    user = data && data.user ? data.user : null;
  } catch {
    user = null;
  }
  if (!user) {
    const login = new URL('/', url);
    login.searchParams.set('login', '1');
    login.searchParams.set('next', url.pathname);
    return Response.redirect(login, 307);
  }

  const headers = new Headers();
  setCookies.forEach((c) => headers.append('set-cookie', c));
  return next({ headers });
}
