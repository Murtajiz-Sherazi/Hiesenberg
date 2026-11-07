// Operator-only: uploads an explicit staging allowlist, never production credentials.
import { readFileSync, writeFileSync, unlinkSync, mkdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
const parse = file => Object.fromEntries(readFileSync(file, "utf8").split(/\r?\n/).filter(line => line && !line.startsWith("#") && line.includes("=")).map(line => { const i = line.indexOf("="); return [line.slice(0, i), line.slice(i + 1)]; }));
const staging = parse(".env.staging"), telegram = parse(".env.omnipresence.staging");
if (new URL(staging.SUPABASE_URL).hostname !== "poufgjucbzovjtonqtxm.supabase.co") throw Error("Isolated staging database required.");
const cli = "C:/Users/syeds/OneDrive/Pictures/Documents/ChatGPT/ARGUS 2/node_modules/wrangler/bin/wrangler.js";
const secrets = {};
for (const name of ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"]) secrets[name] = staging[name];
for (const name of ["TELEGRAM_BOT_TOKEN", "TELEGRAM_WEBHOOK_SECRET", "TELEGRAM_SETUP_USER_ID", "TELEGRAM_SETUP_CHAT_ID", "HEISENBERG_WORKER_SECRET"]) secrets[name] = telegram[name];
if (Object.values(secrets).some(value => !value)) throw Error("Missing staging secret.");
mkdirSync("artifacts", { recursive: true });
const file = "artifacts/telegram-worker-secrets.json";
writeFileSync(file, JSON.stringify(secrets), { mode: 0o600 });
try {
  const result = spawnSync(process.execPath, [cli, "deploy", "--config", "cloudflare/wrangler.jsonc", "--tsconfig", "C:/Users/syeds/Heisenberg/tsconfig.json", "--secrets-file", "C:/Users/syeds/Heisenberg/" + file, "--minify"], { encoding: "utf8", env: { ...process.env, WRANGLER_LOG_PATH: "C:/Users/syeds/Heisenberg/artifacts/wrangler-staging.log", WRANGLER_SEND_METRICS: "false" }, timeout: 120000 });
  if (result.status !== 0) { console.error("Staging Worker deployment failed. Raw provider output suppressed to protect secrets."); process.exitCode = 1; }
  else {
    const url = result.stdout.match(/https:\/\/heisenberg-omnipresence-staging\.[a-z0-9-]+\.workers\.dev/);
    console.log(JSON.stringify({ deployed: true, url: url?.[0] || null }));
    const response = await fetch(staging.SUPABASE_URL + "/rest/v1/rpc/hb_omni_configure", { method: "POST", headers: { apikey: staging.SUPABASE_SERVICE_ROLE_KEY, Authorization: "Bearer " + staging.SUPABASE_SERVICE_ROLE_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ p_digest: createHash("sha256").update(telegram.HEISENBERG_WORKER_SECRET).digest("hex") }), signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw Error("Staging service authorization registration failed.");
    console.log("Staging worker authorization registered. Telegram webhook remains unchanged.");
  }
} catch { console.error("Staging provisioning did not complete. No credential values displayed."); process.exitCode = 1; }
finally { unlinkSync(file); }
