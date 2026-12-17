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

/* Phones / small tablets get a "use a laptop" screen instead of the compiler (styled in header.css). */
const SMALL = '(max-width:880px), (hover:none) and (pointer:coarse) and (max-width:1180px)';
function mobileBlock() {
  if (document.getElementById('mobileBlock')) return;
  const name = (document.title.split(/[|·—]/)[0] || 'This compiler').trim();
  const box = document.createElement('div');
  box.id = 'mobileBlock'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'mbTitle');
  box.innerHTML = '<div class="mb-card"><i class="mb-mark" aria-hidden="true">HS</i>'
    + '<span class="mb-icon" aria-hidden="true">\u{1F4BB}</span>'
    + '<h1 id="mbTitle">Please open this on a laptop or desktop</h1><p></p>'
    + '<a href="' + new URL('../', location.href).pathname + '">← Back to Compiler Hub</a></div>';
  box.querySelector('p').textContent = name + ' needs a bigger screen and a keyboard to write and run code. You can still browse Compiler Hub on your phone.';
  document.body.appendChild(box);
}

(async () => {
  window.__hubGuardLoaded = true;
  const ready = (fn) => document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', fn, { once: true }) : fn();
  const allowMobile = root.hasAttribute('data-allow-mobile');   /* the training site reads fine on a phone */
  if (!allowMobile && matchMedia(SMALL).matches) { root.classList.remove('hub-wait'); ready(mobileBlock); return; }
  if (!allowMobile) addEventListener('resize', () => { if (matchMedia(SMALL).matches) ready(mobileBlock); });
  if (!configured) { root.classList.remove('hub-wait'); ready(() => { addButtons(null); lockRunWidth(); }); console.warn('Compiler Hub: login is off (auth/config.js is empty).'); return; }
  const user = await currentUser();
  if (!user) return toLogin();
  root.classList.remove('hub-wait');
  ready(() => { addButtons(user); lockRunWidth(); });
  /* logged out in another tab -> leave this one too */
  supabase.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_OUT') toLogin(); });
})().catch(() => toLogin());
