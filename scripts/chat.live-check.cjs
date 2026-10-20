// Live Gemini, synthetic in-memory records only. No production database access.
// Run explicitly: node --env-file=.env.local scripts/chat.live-check.cjs
const assert = require("node:assert/strict");
const { createLoader } = require("./test-loader.cjs");
let data = {};
let revision = 0;
const load = createLoader({
  env: {
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    GEMINI_MODEL: process.env.GEMINI_MODEL,
    SUPABASE_URL: "https://synthetic.test",
    SUPABASE_SERVICE_ROLE_KEY: "synthetic",
  },
  overrides: { '@/lib/accounts/context': {requireAccountContext:()=>({account:{id:'owner',account_type:'ADMIN',permissions:[]},sessionId:'synthetic',sessionDigest:'synthetic'}),hasCapability:()=>true} },
  fetch: async (url, options = {}) => {
    const host = new URL(url).hostname;
    if (host === "generativelanguage.googleapis.com")
      return fetch(url, options);
    if (host !== "synthetic.test")
      throw Error("Unexpected network destination");
    if (url.endsWith("/hb_read_state")) return {ok:true,json:async()=>({revision,data:structuredClone(data)})};
    if (options.method === "POST") {
      const body = JSON.parse(options.body);
      if (body.expected_revision !== revision)
        return { ok: true, json: async () => false };
      data = structuredClone(body.new_data);
      revision++;
      return { ok: true, json: async () => true };
    }
    return {
      ok: true,
      json: async () => [{ revision, data: structuredClone(data) }],
    };
  },
});
(async () => {
  const { chatWithProfessorHeisenberg: chat } = load("src/ai/openaiClient.ts");
  const reply = await chat({
    message:
      "Synthetic connectivity test. Say READY. Do not create any records.",
  });
  assert.ok(reply.message.trim());
  console.log("PASS: live Gemini chat returns text with synthetic context");
  const created = await chat({
    message:
      "Create one goal named Synthetic chat test. This is a trivial connectivity test: no milestones, tasks or research.",
    executionId: "synthetic-create",
  });
  assert.ok(
    created.actions?.some(
      (action) =>
        action.action === "create_goal" && action.status === "executed",
    ),
  );
  const id = data.goals[0].id;
  const proposed = await chat({
    message: `Delete the synthetic goal with ID ${id}. Request its deletion approval; do not claim deletion has executed.`,
    executionId: "synthetic-delete",
  });
  assert.ok(
    proposed.actions?.some(
      (action) =>
        action.action === "delete_data" &&
        action.status === "approval_required",
    ),
  );
  assert.equal(data.goals.length, 1);
  console.log(
    "PASS: live chatbot creates a synthetic goal and requests approval before deletion",
  );
})().catch((error) => {
  console.error("FAIL:", error.message.replace(/AIza[\w-]+/g, "[redacted]"));
  process.exitCode = 1;
});
