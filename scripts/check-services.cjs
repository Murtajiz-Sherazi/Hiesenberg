// Read-only connectivity checks. Run with node --env-file=.env.local.
// Never logs URLs, keys, model output or personal records.
async function check(name, variables, request) {
  if (variables.some(key => !process.env[key])) {
    console.log(`${name}: NOT CONFIGURED`); return;
  }
  try {
    const response = await request();
    console.log(`${name}: HTTP ${response.status}`);
    if (!response.ok) process.exitCode = 1;
  } catch { console.log(`${name}: CONNECTION FAILED`); process.exitCode = 1; }
}
Promise.all([
  check('Supabase owner row', ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'], () =>
    fetch(`${process.env.SUPABASE_URL}/rest/v1/heisenberg_state?account_id=eq.owner&select=revision`, {
      headers: { apikey: process.env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}` },
      signal: AbortSignal.timeout(10000),
    }).then(async response => {
      if (response.ok) {
        const rows = await response.json();
        console.log(`Supabase initialization: ${Array.isArray(rows) && rows.length === 1 ? 'OWNER ROW PRESENT' : 'OWNER ROW MISSING'}`);
      }
      return response;
    })),
  check('Gemini model access (no generation)', ['GEMINI_API_KEY'], () =>
    fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(process.env.GEMINI_MODEL || 'gemini-3.8-flash')}`, {
      headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY }, signal: AbortSignal.timeout(10000),
    })),
  ...(process.argv.includes('--generate') ? [check('Gemini synthetic generation (16 output tokens maximum)', ['GEMINI_API_KEY'], () =>
    fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(process.env.GEMINI_MODEL || 'gemini-3.8-flash')}:generateContent`, {
      method: 'POST', headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: 'Connectivity check. Reply only READY.' }] }], generationConfig: { maxOutputTokens: 16 } }),
      signal: AbortSignal.timeout(30000),
    }).then(async response => {
      if (response.ok) {
        const data = await response.json();
        console.log(`Gemini generation result: ${data.candidates?.some(candidate => candidate.content?.parts?.some(part => typeof part.text === 'string' && part.text.trim())) ? 'TEXT RETURNED' : 'NO TEXT RETURNED'}`);
      }
      return response;
    }))] : []),
  check('Redis PING (no writes)', ['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN'], () =>
    fetch(process.env.UPSTASH_REDIS_REST_URL, {
      method: 'POST', headers: { Authorization: `Bearer ${process.env.UPSTASH_REDIS_REST_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(['PING']), signal: AbortSignal.timeout(10000),
    })),
]);
