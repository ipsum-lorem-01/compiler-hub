/* Hub page: anyone can browse. Opening a compiler needs a login -
   logged in -> go straight there; logged out -> popup, then on to the compiler. */
import { configured, supabase, currentUser, displayName, safeNext } from './client.js';

const $ = (id) => document.getElementById(id);
const modal = $('authModal'), form = $('authForm'), msg = $('authMsg'), go = $('authGo');
const pwForm = $('pwForm'), pwMsg = $('pwMsg'), pwGo = $('pwGo');
let mode = 'login', next = null, user = null, lastFocused = null;

const say = (t, bad) => { msg.textContent = t; msg.className = 'au-msg' + (bad ? ' au-bad' : ''); };
const sayPw = (t, kind) => {
  pwMsg.textContent = t;
  pwMsg.className = 'au-msg' + (kind === 'bad' ? ' au-bad' : kind === 'ok' ? ' au-ok' : '');
};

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
  lastFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  next = safeNext(target);
  $('auTitle').textContent = 'Welcome to Compiler Hub';
  $('auSub').textContent = next ? 'Log in to open the ' + (compilerName(next) || 'compiler') + '.' : 'One account opens every compiler.';
  $('auTabs').hidden = false;
  form.hidden = false;
  pwForm.hidden = true;
  sayPw('');
  setMode(m || 'login');
  modal.hidden = false; document.documentElement.classList.add('au-open');
  (mode === 'register' ? $('auName') : $('auEmail')).focus();
}
function openPassword() {
  if (!user) return;
  lastFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  next = null;
  $('auTitle').textContent = 'Change password';
  $('auSub').textContent = 'Signed in as ' + (user.email || displayName(user)) + '.';
  $('auTabs').hidden = true;
  form.hidden = true;
  pwForm.hidden = false;
  pwForm.reset();
  $('pwCur').type = 'password'; $('pwEyeCur').textContent = 'Show';
  $('pwNew').type = 'password'; $('pwNew2').type = 'password'; $('pwEyeNew').textContent = 'Show';
  sayPw('');
  modal.hidden = false; document.documentElement.classList.add('au-open');
  $('pwCur').focus();
}
function close() {
  modal.hidden = true; document.documentElement.classList.remove('au-open');
  if (lastFocused && lastFocused.isConnected && typeof lastFocused.focus === 'function') lastFocused.focus();
  lastFocused = null;
}
function compilerName(path) {
  const slug = path.split('?')[0].replace(/^.*\/([^/]+)\/?$/, '$1');
  if (!slug) return '';
  const escaped = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(slug) : slug.replace(/[^a-zA-Z0-9_-]/g, '\\$&');
  const link = document.querySelector('a[data-compiler="' + escaped + '"][data-label]');
  if (link) return link.dataset.label;
  const card = document.querySelector('.card a[data-compiler="' + escaped + '"]');
  return card ? card.closest('.card').dataset.name + ' compiler' : '';
}
const goTo = (path) => location.assign(path);

function renderHeader() {
  const box = $('authBox');
  box.innerHTML = '';
  if (user) {
    const hi = document.createElement('span'); hi.className = 'au-hi'; hi.textContent = 'Hi, ' + displayName(user);
    const pw = document.createElement('button'); pw.type = 'button'; pw.id = 'changePwBtn'; pw.className = 'btn';
    pw.innerHTML = '<span class="au-long">Change </span>password';
    pw.title = 'Change your password';
    pw.addEventListener('click', openPassword);
    const out = document.createElement('button'); out.type = 'button'; out.className = 'btn'; out.textContent = 'Log out';
    out.addEventListener('click', async () => { await supabase.auth.signOut(); });
    box.append(hi, pw, out);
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
  const u = new URL(a.href);
  open(u.pathname + u.search);
});

modal.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
modal.addEventListener('click', (e) => { if (e.target === modal || e.target.closest('[data-close]')) close(); });
modal.addEventListener('keydown', (e) => {
  if (e.key !== 'Tab' || modal.hidden) return;
  const focusable = [...modal.querySelectorAll('button:not([hidden]):not(:disabled), input:not([hidden]):not(:disabled), a[href], [tabindex]:not([tabindex="-1"])')]
    .filter((el) => !el.closest('[hidden]') && el.offsetParent !== null);
  if (!focusable.length) return;
  const first = focusable[0], last = focusable[focusable.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !modal.hidden) close(); });
$('auEye').addEventListener('click', () => {
  const p = $('auPass'), show = p.type === 'password';
  p.type = show ? 'text' : 'password'; $('auEye').textContent = show ? 'Hide' : 'Show';
});
$('pwEyeCur').addEventListener('click', () => {
  const p = $('pwCur'), show = p.type === 'password';
  p.type = show ? 'text' : 'password'; $('pwEyeCur').textContent = show ? 'Hide' : 'Show';
});
$('pwEyeNew').addEventListener('click', () => {
  const p1 = $('pwNew'), p2 = $('pwNew2'), show = p1.type === 'password';
  p1.type = show ? 'text' : 'password'; p2.type = show ? 'text' : 'password';
  $('pwEyeNew').textContent = show ? 'Hide' : 'Show';
});

/* Never send reset emails: tell locked-out users how to contact Hussain S I directly. */
$('auForgot').addEventListener('click', () => {
  msg.className = 'au-msg';
  msg.textContent = 'Email resets are turned off. To reset a forgotten password, ';
  const link = document.createElement('a');
  link.href = '#contact';
  link.textContent = 'contact Hussain S I';
  link.addEventListener('click', () => close());
  msg.append(link, document.createTextNode(' (hussain.psum@gmail.com) to update it in Supabase.'));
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
    if (!data.session) {
      say('Account created, but Confirm email is still on in Supabase. Turn Confirm email off in Supabase Auth settings so users start right away.', true);
      setMode('login');
      return;
    }
    user = data.session.user; renderHeader();
    if (next) { say('Opening…'); goTo(next); } else close();
  } finally { busy = false; go.disabled = false; }
});

let pwBusy = false;
pwForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (pwBusy || !user || !user.email) return;
  const cur = $('pwCur').value, nextPw = $('pwNew').value, confirmPw = $('pwNew2').value;
  if (!cur) { sayPw('Enter your current password.', 'bad'); return $('pwCur').focus(); }
  if (nextPw.length < 6) { sayPw('New password must be at least 6 characters.', 'bad'); return $('pwNew').focus(); }
  if (nextPw !== confirmPw) { sayPw('New passwords do not match.', 'bad'); return $('pwNew2').focus(); }
  if (nextPw === cur) { sayPw('New password must be different from your current password.', 'bad'); return $('pwNew').focus(); }
  pwBusy = true; pwGo.disabled = true; sayPw('Checking current password…');
  try {
    const { error: verifyErr } = await supabase.auth.signInWithPassword({ email: user.email, password: cur });
    if (verifyErr) { sayPw('Current password is incorrect.', 'bad'); return $('pwCur').focus(); }
    sayPw('Updating password…');
    const { error: updErr } = await supabase.auth.updateUser({ password: nextPw });
    if (updErr) { sayPw(updErr.message, 'bad'); return; }
    pwForm.reset();
    sayPw('Password updated.', 'ok');
    setTimeout(() => { if (!modal.hidden && !pwForm.hidden) close(); }, 900);
  } finally { pwBusy = false; pwGo.disabled = false; }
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
