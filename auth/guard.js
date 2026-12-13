/* Runs on every compiler page. middleware.js already blocks logged-out visitors on Vercel;
   this does the same in the browser (and on Live Server) and adds the header buttons. */
import { configured, supabase, currentUser, displayName } from './client.js';

const root = document.documentElement;
const toLogin = () => location.replace(new URL('../?login=1&next=' + encodeURIComponent(location.pathname), location.href));

/* Run changes its label while running (Run -> Stop, Build Now -> Abort). Keep it at its widest
   so the button never shifts in the header; re-measured when the window is resized. */
function lockRunWidth() {
  const run = document.querySelector('.bar #runBtn, .bar > #run');
  if (!run) return;
  const lock = () => { run.style.minWidth = ''; run.style.minWidth = run.getBoundingClientRect().width + 'px'; };
  lock();
  let t; addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => { if (!/stop|abort|running/i.test(run.textContent)) lock(); }, 150); });
}

function addButtons(user) {
  const theme = document.getElementById('theme') || document.getElementById('theme-toggle');
  const cls = theme ? theme.className : '';
  const home = document.createElement('a');
  home.id = 'hubHome'; home.className = cls; home.href = new URL('../', location.href).pathname;
  home.innerHTML = '<span aria-hidden="true">\u2190</span><span class="hh-l">&nbsp;All compilers</span>';
  home.title = 'All compilers'; home.setAttribute('aria-label', 'All compilers'); home.style.textDecoration = 'none';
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
  if (!configured) { root.classList.remove('hub-wait'); ready(() => { addButtons(null); lockRunWidth(); }); console.warn('Compiler Hub: login is off (auth/config.js is empty).'); return; }
  const user = await currentUser();
  if (!user) return toLogin();
  root.classList.remove('hub-wait');
  ready(() => { addButtons(user); lockRunWidth(); });
  /* logged out in another tab -> leave this one too */
  supabase.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_OUT') toLogin(); });
})().catch(() => toLogin());
