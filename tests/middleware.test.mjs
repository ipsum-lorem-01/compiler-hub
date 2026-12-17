import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

let mockUserResult = { data: { user: null } };
let mockCookiesToSet = [];
let throwGetUser = false;

globalThis.__mwTestHooks = {
  get userResult() { return mockUserResult; },
  get cookiesToSet() { return mockCookiesToSet; },
  get throwGetUser() { return throwGetUser; },
};

register('./mock-loader.mjs', import.meta.url);

const { default: middleware, readCookies } = await import(new URL('../middleware.js', import.meta.url).href);

test('readCookies handles valid, flag-only, and malformed percent-encoded cookies', () => {
  assert.deepEqual(readCookies(''), []);
  assert.deepEqual(
    readCookies('a=1; flagonly; encoded=hello%20world; bad=%E0%A4%A; eq=a=b=c'),
    [
      { name: 'a', value: '1' },
      { name: 'encoded', value: 'hello world' },
      { name: 'bad', value: '%E0%A4%A' },
      { name: 'eq', value: 'a=b=c' },
    ]
  );
});

test('middleware fails closed with 503 in production when Supabase env vars are missing', async () => {
  const prevUrl = process.env.SUPABASE_URL;
  const prevKey = process.env.SUPABASE_ANON_KEY;
  const prevEnv = process.env.VERCEL_ENV;
  try {
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_ANON_KEY;
    process.env.VERCEL_ENV = 'production';
    const res = await middleware(new Request('https://compiler-hub.vercel.app/playwright'));
    assert.equal(res.status, 503);
  } finally {
    if (prevUrl !== undefined) process.env.SUPABASE_URL = prevUrl;
    if (prevKey !== undefined) process.env.SUPABASE_ANON_KEY = prevKey;
    if (prevEnv !== undefined) process.env.VERCEL_ENV = prevEnv;
    else delete process.env.VERCEL_ENV;
  }
});

test('middleware stays open in non-production preview when Supabase env vars are missing', async () => {
  const prevUrl = process.env.SUPABASE_URL;
  const prevKey = process.env.SUPABASE_ANON_KEY;
  const prevEnv = process.env.VERCEL_ENV;
  try {
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_ANON_KEY;
    delete process.env.VERCEL_ENV;
    const res = await middleware(new Request('http://localhost:3000/playwright'));
    assert.equal(res.headers.get('x-middleware-next'), '1');
  } finally {
    if (prevUrl !== undefined) process.env.SUPABASE_URL = prevUrl;
    if (prevKey !== undefined) process.env.SUPABASE_ANON_KEY = prevKey;
    if (prevEnv !== undefined) process.env.VERCEL_ENV = prevEnv;
  }
});

test('middleware redirects unauthenticated requests and survives getUser errors', async () => {
  const prevUrl = process.env.SUPABASE_URL;
  const prevKey = process.env.SUPABASE_ANON_KEY;
  process.env.SUPABASE_URL = 'https://example.supabase.co';
  process.env.SUPABASE_ANON_KEY = 'anon';
  try {
    mockUserResult = { data: { user: null } };
    mockCookiesToSet = [];
    throwGetUser = false;
    const r1 = await middleware(new Request('https://compiler-hub.vercel.app/playwright', {
      headers: { cookie: 'bad=%E0%A4%A' },
    }));
    assert.equal(r1.status, 307);
    assert.equal(r1.headers.get('location'), 'https://compiler-hub.vercel.app/?login=1&next=%2Fplaywright');

    throwGetUser = true;
    const r2 = await middleware(new Request('https://compiler-hub.vercel.app/java'));
    assert.equal(r2.status, 307);
    assert.equal(r2.headers.get('location'), 'https://compiler-hub.vercel.app/?login=1&next=%2Fjava');
  } finally {
    throwGetUser = false;
    if (prevUrl !== undefined) process.env.SUPABASE_URL = prevUrl; else delete process.env.SUPABASE_URL;
    if (prevKey !== undefined) process.env.SUPABASE_ANON_KEY = prevKey; else delete process.env.SUPABASE_ANON_KEY;
  }
});

test('middleware allows authenticated user and forwards refreshed cookies', async () => {
  const prevUrl = process.env.SUPABASE_URL;
  const prevKey = process.env.SUPABASE_ANON_KEY;
  process.env.SUPABASE_URL = 'https://example.supabase.co';
  process.env.SUPABASE_ANON_KEY = 'anon';
  try {
    mockUserResult = { data: { user: { id: 'u1' } } };
    mockCookiesToSet = [{ name: 'sb-auth', value: 'tok', options: { path: '/', maxAge: 3600 } }];
    throwGetUser = false;
    const res = await middleware(new Request('https://compiler-hub.vercel.app/typescript'));
    assert.equal(res.headers.get('x-middleware-next'), '1');
    assert.match(res.headers.get('set-cookie') || '', /sb-auth=tok/);
  } finally {
    mockCookiesToSet = [];
    if (prevUrl !== undefined) process.env.SUPABASE_URL = prevUrl; else delete process.env.SUPABASE_URL;
    if (prevKey !== undefined) process.env.SUPABASE_ANON_KEY = prevKey; else delete process.env.SUPABASE_ANON_KEY;
  }
});
