function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 256_000) reject(new Error('Payload too large'));
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(body || '{}'));
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
}

const toBase64 = (s) => Buffer.from(s, 'utf8').toString('base64');
const fromBase64 = (s) => (s ? Buffer.from(s, 'base64').toString('utf8') : '');

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  const judgeUrl = process.env.JUDGE0_API_URL ? process.env.JUDGE0_API_URL.trim().replace(/\/$/, '') : '';
  if (!judgeUrl) {
    return sendJson(res, 503, {
      status: 'not_configured',
      configured: false,
      message:
        'Isolated code execution service (JUDGE0_API_URL) is not configured on Vercel. Add JUDGE0_API_URL (and optional JUDGE0_API_KEY / JUDGE0_API_HOST) in Environment Variables.',
    });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    return sendJson(res, 400, { status: 'error', message: 'Invalid JSON request body.' });
  }

  if (!body.sourceCode || !body.driverHarnessJava) {
    return sendJson(res, 400, { status: 'error', message: 'Missing Java sourceCode or driver harness.' });
  }

  const combinedSource = `${String(body.sourceCode).replace(/\bpublic\s+class\s+Solution\b/, 'class Solution')}\n\n${body.driverHarnessJava}`;
  const headers = { 'Content-Type': 'application/json' };
  if (process.env.JUDGE0_API_KEY?.trim()) headers['X-RapidAPI-Key'] = process.env.JUDGE0_API_KEY.trim();
  if (process.env.JUDGE0_API_HOST?.trim()) headers['X-RapidAPI-Host'] = process.env.JUDGE0_API_HOST.trim();

  const casesToRun =
    body.customInput !== undefined
      ? [{ id: 'custom', label: 'Custom Input', conceptTag: 'custom', rawInput: body.customInput, expectedOutput: '' }]
      : body.cases || [];

  try {
    const caseResults = [];
    let compileError = '';
    let maxRuntimeMs = 0;
    let maxMemoryKb = 0;
    let overallStatus = 'accepted';

    for (const tc of casesToRun) {
      const resp = await fetch(`${judgeUrl}/submissions?base64_encoded=true&wait=true`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          language_id: 62,
          source_code: toBase64(combinedSource),
          stdin: toBase64(tc.rawInput),
          cpu_time_limit: 2,
          memory_limit: 128000,
        }),
      });

      if (!resp.ok) {
        return sendJson(res, 502, {
          status: 'error',
          message: `Judge0 upstream returned HTTP ${resp.status}.`,
        });
      }

      const data = await resp.json();
      const statusId = data.status?.id ?? 0;
      const stdout = fromBase64(data.stdout).trim();
      const stderr = fromBase64(data.stderr).trim();
      const compOut = fromBase64(data.compile_output).trim();
      const runtimeMs = data.time ? Math.round(Number(data.time) * 1000) : 0;
      maxRuntimeMs = Math.max(maxRuntimeMs, runtimeMs);
      maxMemoryKb = Math.max(maxMemoryKb, data.memory ?? 0);

      if (statusId === 6 || compOut) {
        compileError = compOut || data.status?.description || 'Compilation error';
        overallStatus = 'compile_error';
        caseResults.push({
          testCaseId: tc.id, label: tc.label, conceptTag: tc.conceptTag, input: tc.rawInput,
          expectedOutput: tc.expectedOutput, actualOutput: '', passed: false, error: compileError, runtimeMs,
        });
        break;
      }

      if (statusId === 5) {
        overallStatus = 'tle';
        caseResults.push({
          testCaseId: tc.id, label: tc.label, conceptTag: tc.conceptTag, input: tc.rawInput,
          expectedOutput: tc.expectedOutput, actualOutput: stdout, passed: false, error: 'Time Limit Exceeded (2.0s)', runtimeMs,
        });
        continue;
      }

      if (statusId >= 7) {
        overallStatus = 'runtime_error';
        caseResults.push({
          testCaseId: tc.id, label: tc.label, conceptTag: tc.conceptTag, input: tc.rawInput,
          expectedOutput: tc.expectedOutput, actualOutput: stdout, passed: false, error: stderr || data.status?.description || 'Runtime error', runtimeMs,
        });
        continue;
      }

      const expected = String(tc.expectedOutput || '').trim();
      const passed = body.customInput !== undefined ? true : stdout === expected;
      if (!passed && overallStatus === 'accepted') overallStatus = 'wrong_answer';

      caseResults.push({
        testCaseId: tc.id, label: tc.label, conceptTag: tc.conceptTag, input: tc.rawInput,
        expectedOutput: expected, actualOutput: stdout, passed, error: stderr || undefined, runtimeMs,
      });
    }

    return sendJson(res, 200, {
      status: overallStatus,
      configured: true,
      passedCount: caseResults.filter((c) => c.passed).length,
      totalCount: caseResults.length,
      runtimeMs: maxRuntimeMs,
      memoryKb: maxMemoryKb,
      compilerMessage: compileError || undefined,
      caseResults,
    });
  } catch (err) {
    return sendJson(res, 502, {
      status: 'error',
      message: err instanceof Error ? err.message : 'Failed to communicate with Judge0 sandbox.',
    });
  }
}
