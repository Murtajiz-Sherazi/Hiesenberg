// Local-only test UI. Uses the existing admin verifier and isolated test storage.
import { readFileSync } from "node:fs";
import { spawn } from "node:child_process";
const parse = file => Object.fromEntries(readFileSync(file, "utf8").split(/\r?\n/).filter(line => line && !line.startsWith("#") && line.includes("=")).map(line => { const i = line.indexOf("="); return [line.slice(0,i),line.slice(i+1).replace(/^(["'])(.*)\1$/, "$2")]; }));
const test = parse(".env.staging"), live = parse(".env.local"), bot = parse(".env.omnipresence.staging");
if (test.SUPABASE_URL !== "https://poufgjucbzovjtonqtxm.supabase.co" || !live.HEISENBERG_KEY_SALT || !/^[a-f0-9]{128}$/i.test(live.HEISENBERG_KEY_HASH || "")) throw Error("The isolated database or existing local admin verifier is unavailable.");
const env = { ...process.env, ...test,
  HEISENBERG_KEY_SALT: live.HEISENBERG_KEY_SALT,
  HEISENBERG_KEY_HASH: live.HEISENBERG_KEY_HASH,
  TELEGRAM_BOT_USERNAME: bot.TELEGRAM_BOT_USERNAME,
  HEISENBERG_WORKER_SECRET: bot.HEISENBERG_WORKER_SECRET,
  HEISENBERG_AI_GATEWAY_URL: "https://heisenberg-omnipresence-staging.murtajizali5477.workers.dev",
  HEISENBERG_AI_PROVIDER: "workers_ai", HEISENBERG_FREE_ONLY: "true",
  HEISENBERG_WORKERS_AI_FREE_VERIFIED: "true", HEISENBERG_TELEGRAM_READY: "true",
  HEISENBERG_AUTONOMY_ENABLED: "false", NEXT_TELEMETRY_DISABLED: "1", NODE_ENV: "development",
};
delete env.VERCEL;
console.log("Local Telegram test: http://127.0.0.1:3100/connect/telegram");
console.log("Use your existing admin key privately. Test data is isolated; production is unchanged.");
const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "--hostname", "127.0.0.1", "--port", "3100"], { env, stdio: "inherit" });
child.on("exit", code => { process.exitCode = code || 0; });
process.on("SIGINT", () => child.kill("SIGINT"));
process.on("SIGTERM", () => child.kill("SIGTERM"));
