/* Hub page: anyone can browse. Opening a compiler needs a login -
   logged in -> go straight there; logged out -> popup, then on to the compiler. */
import { configured, supabase, currentUser, displayName, safeNext } from './client.js';

const $ = (id) => document.getElementById(id);
const modal = $('authModal'), form = $('authForm'), msg = $('authMsg'), go = $('authGo');
let mode = 'login', next = null, user = null;

const say = (t, bad) => { msg.textContent = t; msg.className = 'au-msg' + (bad ? ' au-bad' : ''); };

function setMode(m) {
  mode = m;
  modal.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.mode === m)));
  $('auNameRow').hidden = m !== 'register';
  $('auPass').autocomplete = m === 'register' ? 'new-password' : 'current-password';
  go.textContent = m === 'register' ? 'Create account' : 'Log in';
  $('auForgot').hidden = m !== 'login';
  say('');
}
function open(target, m) {
  next = safeNext(target);
  $('auSub').textContent = next ? 'Log in to open the ' + (compilerName(next) || 'compiler') + '.' : 'One account opens every compiler.';
  setMode(m || 'login');
  modal.hidden = false; document.documentElement.classList.add('au-open');
  (mode === 'register' ? $('auName') : $('auEmail')).focus();
}
function close() { modal.hidden = true; document.documentElement.classList.remove('au-open'); }
function compilerName(path) {
  const slug = path.replace(/^.*\/([^/]+)\/?$/, '$1');
  const link = document.querySelector('a[data-compiler="' + slug + '"][data-label]');
  if (link) return link.dataset.label;
  const card = document.querySelector('.card a[data-compiler="' + slug + '"]');
  return card ? card.closest('.card').dataset.name + ' compiler' : '';
}
const goTo = (path) => location.assign(path);

function renderHeader() {
  const box = $('authBox');
  box.innerHTML = '';
  if (user) {
    const hi = document.createElement('span'); hi.className = 'au-hi'; hi.textContent = 'Hi, ' + displayName(user);
    const out = document.createElement('button'); out.type = 'button'; out.className = 'btn'; out.textContent = 'Log out';
    out.addEventListener('click', async () => { await supabase.auth.signOut(); });
    box.append(hi, out);
  } else {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn btn-primary'; b.textContent = 'Log in / Register';
    b.addEventListener('click', () => open(null));
    box.append(b);
  }
}

/* every compiler link: straight through when logged in, popup when not */
document.addEventListener('click', (e) => {
  const a = e.target.closest && e.target.closest('a[data-compiler]');
  if (!a || !configured || user || e.ctrlKey || e.metaKey || e.shiftKey) return;
  e.preventDefault();
  open(new URL(a.href).pathname);
});

modal.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
modal.addEventListener('click', (e) => { if (e.target === modal || e.target.closest('[data-close]')) close(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !modal.hidden) close(); });
$('auEye').addEventListener('click', () => {
  const p = $('auPass'), show = p.type === 'password';
  p.type = show ? 'text' : 'password'; $('auEye').textContent = show ? 'Hide' : 'Show';
});

$('auForgot').addEventListener('click', async () => {
  const email = $('auEmail').value.trim();
  if (!email) { say('Enter your email first, then press "Forgot password?".', true); $('auEmail').focus(); return; }
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: new URL('reset.html', location.href).href });
  say(error ? error.message : 'If that email has an account, a reset link is on its way.', !!error);
});

let busy = false;
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (busy) return;
  const name = $('auName').value.trim(), email = $('auEmail').value.trim(), password = $('auPass').value;
  if (mode === 'register' && !name) { say('Enter your name.', true); return $('auName').focus(); }
  if (!email) { say('Enter your email.', true); return $('auEmail').focus(); }
  if (password.length < 6) { say('Password must be at least 6 characters.', true); return $('auPass').focus(); }
  busy = true; go.disabled = true; say(mode === 'register' ? 'Creating your account…' : 'Logging in…');
  try {
    const { data, error } = mode === 'register'
      ? await supabase.auth.signUp({ email, password, options: { data: { name } } })
      : await supabase.auth.signInWithPassword({ email, password });
    if (error) { say(error.message === 'Invalid login credentials' ? 'Wrong email or password.' : error.message, true); return; }
    if (!data.session) { say('Account created. Check your email to confirm it, then log in.'); setMode('login'); return; }
    user = data.session.user; renderHeader();
    if (next) { say('Opening…'); goTo(next); } else close();
  } finally { busy = false; go.disabled = false; }
});

(async () => {
  if (!configured) { renderHeader(); $('authBox').hidden = true; return; }
  user = await currentUser();
  renderHeader();
  supabase.auth.onAuthStateChange((_ev, s) => { user = s ? s.user : null; renderHeader(); });
  /* sent here by a compiler page or middleware.js */
  const p = new URLSearchParams(location.search);
  const target = safeNext(p.get('next'));
  if (p.get('login') || target) {
    history.replaceState(null, '', location.pathname + location.hash);
    if (user && target) return goTo(target);
    if (!user) open(target);
  }
})();
