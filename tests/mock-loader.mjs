const SUPABASE_MOCK = `
export function createServerClient(_url, _key, opts) {
  const hooks = globalThis.__mwTestHooks || { userResult: { data: { user: null } }, cookiesToSet: [], throwGetUser: false };
  if (hooks.cookiesToSet && hooks.cookiesToSet.length) {
    opts.cookies.setAll(hooks.cookiesToSet);
  }
  return {
    auth: {
      async getUser() {
        if (hooks.throwGetUser) throw new Error('network down');
        return hooks.userResult;
      }
    }
  };
}
`;

const EDGE_MOCK = `
export function next(init) {
  const headers = new Headers(init && init.headers);
  headers.set('x-middleware-next', '1');
  return new Response(null, { status: 200, headers });
}
`;

export async function resolve(specifier, context, nextResolve) {
  if (specifier === '@supabase/ssr') {
    return { url: 'data:text/javascript;charset=utf-8,' + encodeURIComponent(SUPABASE_MOCK), shortCircuit: true };
  }
  if (specifier === '@vercel/edge') {
    return { url: 'data:text/javascript;charset=utf-8,' + encodeURIComponent(EDGE_MOCK), shortCircuit: true };
  }
  return nextResolve(specifier, context);
}
