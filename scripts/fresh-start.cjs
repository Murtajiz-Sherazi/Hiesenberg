// Legacy pure reset planner retained for historical tests. CLI execution is retired.
const { randomUUID } = require("node:crypto");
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

if (require.main === module) {
  console.error(
    "Legacy owner reset is retired. Use the account-scoped Admin Control Center; the sole administrator cannot be reset there.",
  );
  process.exitCode = 1;
}
