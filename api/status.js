export default function handler(_req, res) {
  const judge0Configured = Boolean(process.env.JUDGE0_API_URL && process.env.JUDGE0_API_URL.trim());
  const supabaseConfigured = Boolean(
    process.env.SUPABASE_URL &&
      process.env.SUPABASE_URL.trim() &&
      process.env.SUPABASE_ANON_KEY &&
      process.env.SUPABASE_ANON_KEY.trim(),
  );

  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json');
  res.end(
    JSON.stringify({
      judge0Configured,
      supabaseConfigured,
      executionMode: judge0Configured ? 'judge0-sandbox' : 'not-configured',
    }),
  );
}
