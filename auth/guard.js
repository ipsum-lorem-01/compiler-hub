/* Runs on every compiler page. middleware.js already blocks logged-out visitors on Vercel;
   this does the same in the browser (and on Live Server) and adds the header buttons. */
import { configured, supabase, currentUser, displayName } from './client.js';

const root = document.documentElement;
const toLogin = () => location.replace(new URL('../?login=1&next=' + encodeURIComponent(location.pathname), location.href));

function addButtons(user) {
  const theme = document.getElementById('theme') || document.getElementById('theme-toggle');
  const cls = theme ? theme.className : '';
  const home = document.createElement('a');
  home.id = 'hubHome'; home.className = cls; home.href = new URL('../', location.href).pathname;
  home.textContent = '\u2190 All compilers'; home.style.textDecoration = 'none';
  if (!user) { if (theme && theme.parentNode) theme.parentNode.insertBefore(home, theme); return; }
  const out = document.createElement('button');
  out.type = 'button'; out.id = 'signOut'; out.className = cls; out.textContent = 'Log out';
  out.title = 'Logged in as ' + displayName(user) + '. Logs you out of every compiler.';
  out.addEventListener('click', async () => { await supabase.auth.signOut(); location.replace(new URL('../', location.href)); });
  if (theme && theme.parentNode) { theme.parentNode.insertBefore(home, theme); theme.parentNode.insertBefore(out, theme); }
  else { out.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:99999'; document.body.appendChild(out); }
}

(async () => {
  const ready = (fn) => document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', fn, { once: true }) : fn();
  if (!configured) { root.classList.remove('hub-wait'); ready(() => addButtons(null)); console.warn('Compiler Hub: login is off (auth/config.js is empty).'); return; }
  const user = await currentUser();
  if (!user) return toLogin();
  root.classList.remove('hub-wait');
  ready(() => addButtons(user));
  /* logged out in another tab -> leave this one too */
  supabase.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_OUT') toLogin(); });
})().catch(() => toLogin());
