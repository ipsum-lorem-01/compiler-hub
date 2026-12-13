# Compiler Hub

One site, one login: `compiler-hub.vercel.app` is public, every compiler (`/playwright`, `/java`, …) needs a Supabase login.

## Layout
- `index.html` – the hub (public) with the Log in / Register popup
- `<compiler>/index.html` – each playground, served at `/<compiler>`
- `auth/` – `config.js` (Supabase URL + anon key), `client.js`, `hub.js` (popup), `guard.js` (compiler pages)
- `middleware.js` – server-side gate on Vercel (logged-out requests never get the page)
- `reset.html` – "forgot password" landing page

## One-time setup
1. **Supabase** → new project → Authentication → Providers → Email on. Turn **Confirm email** off if users should start right away.
2. Authentication → URL Configuration: Site URL `https://compiler-hub.vercel.app`; Redirect URLs `https://compiler-hub.vercel.app/**`.
3. Put the project URL and **anon** key in `auth/config.js` (never the service_role key).
4. **Vercel** → project `compiler-hub` → Settings → Environment Variables: `SUPABASE_URL`, `SUPABASE_ANON_KEY` (same values).
5. Push this folder to GitHub and connect the repo to the `compiler-hub` Vercel project.

## Adding a compiler
Copy its page to `<slug>/index.html` with the `HUB-GUARD` block (see any compiler page) in place of its old sign-in,
point its card in `index.html` at `<slug>` with `data-compiler="<slug>"`, and add `/<slug>/:path*` to the matcher in `middleware.js`.

## Local preview
Live Server works (open `compiler-hub/index.html`). Middleware only runs on Vercel (`vercel dev` to try it locally);
with `auth/config.js` empty, login is off and every compiler opens.
