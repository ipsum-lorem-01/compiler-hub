/* One Supabase client shared by the hub and every compiler. @supabase/ssr keeps the session
   in a cookie (path=/), so a login on the hub is seen by every compiler and by middleware.js. */
import { createBrowserClient } from 'https://cdn.jsdelivr.net/npm/@supabase/ssr@0.5.2/+esm';

const cfg = window.HUB_AUTH || {};
export const configured = !!(cfg.url && cfg.anonKey);
export const supabase = configured ? createBrowserClient(cfg.url, cfg.anonKey) : null;

export async function currentUser() {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session ? data.session.user : null;
}
export const displayName = (u) =>
  (u && u.user_metadata && u.user_metadata.name) || (u && u.email ? u.email.split('@')[0] : '');

/* only same-site paths, never //evil.com or https://... */
export const safeNext = (n) => (typeof n === 'string' && /^\/(?!\/)/.test(n) ? n : null);
