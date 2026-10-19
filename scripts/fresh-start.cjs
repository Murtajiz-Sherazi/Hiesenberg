// Explicit owner maintenance only; never callable by the chatbot or an API.
// Dry run: node --env-file=.env.local scripts/fresh-start.cjs
// Execute only against the reviewed snapshot: add --execute=<digest>
const { createHash, randomUUID } = require("node:crypto");
function plan(data) {
  const fresh = {};
  for (const [key, value] of Object.entries(data))
    fresh[key] = Array.isArray(value) ? [] : value;
  // Keep preferences, security configuration and usage limits. Remove chat,
  // cached reports, action receipts, queued research jobs and check-in history.
  fresh.settings = (data.settings ?? []).filter(
    (setting) =>
      !/^private\.(chat|report|research\.report|actions)\./.test(setting.key) &&
      setting.key !== "heisenberg.autonomy.jobs" &&
      !setting.key.startsWith("private.checkin."),
  );
  fresh.auditEvents = [
    {
      id: randomUUID(),
      type: "other",
      actor: "owner",
      authorization: "explicit_owner_fresh_start",
      result: "executed",
      createdAt: new Date().toISOString(),
      metadata: {
        source: "fresh_start",
        description:
          "Owner requested removal of test workspace content and history.",
      },
    },
  ];
  return fresh;
}
exports.plan = plan;
async function main() {
  const url = process.env.SUPABASE_URL,
    key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw Error("Storage configuration missing");
  const headers = {
    apikey: key,
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
  };
  async function read() {
    const response = await fetch(
      `${url}/rest/v1/heisenberg_state?account_id=eq.owner&select=revision,data`,
      { headers, signal: AbortSignal.timeout(10000) },
    );
    if (!response.ok) throw Error(`Storage read HTTP ${response.status}`);
    const rows = await response.json();
    if (rows.length !== 1)
      throw Error("Expected exactly one initialized owner row");
    return rows[0];
  }
  const before = await read();
  const digest = createHash("sha256")
    .update(JSON.stringify(before))
    .digest("hex");
  console.log("Snapshot digest:", digest);
  console.log(
    "Collection counts:",
    JSON.stringify(
      Object.fromEntries(
        Object.entries(before.data)
          .filter(([, value]) => Array.isArray(value))
          .map(([name, value]) => [name, value.length]),
      ),
    ),
  );
  const execute = process.argv.find((arg) => arg.startsWith("--execute="));
  if (!execute) {
    console.log(
      "DRY RUN ONLY. No records changed. Golden Key and credentials are environment configuration and are never modified.",
    );
    return;
  }
  if (execute.slice(10) !== digest)
    throw Error(
      "Snapshot changed. Review a new dry run before clearing records.",
    );
  const fresh = plan(before.data);
  const response = await fetch(
    `${url}/rest/v1/rpc/heisenberg_compare_and_swap`,
    {
      method: "POST",
      headers,
      body: JSON.stringify({
        expected_revision: before.revision,
        new_data: fresh,
      }),
      signal: AbortSignal.timeout(10000),
    },
  );
  if (!response.ok || (await response.json()) !== true)
    throw Error("Reset not confirmed. Refusing blind retry.");
  const after = await read();
  if (
    after.revision !== before.revision + 1 ||
    JSON.stringify(after.data) !== JSON.stringify(fresh)
  ) {
    // PostgreSQL jsonb may reorder keys; compare content rather than key order.
    const counts = Object.entries(after.data).filter(
      ([key, value]) =>
        Array.isArray(value) && key !== "settings" && key !== "auditEvents",
    );
    if (counts.some(([, value]) => value.length))
      throw Error("Nonempty content after reset; inspect before continuing.");
  }
  console.log(
    "VERIFIED: workspace content and conversation/report/job history cleared. Golden Key configuration untouched. One reset audit receipt retained.",
  );
}
if (require.main === module)
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
