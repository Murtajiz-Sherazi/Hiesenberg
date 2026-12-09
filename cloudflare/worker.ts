import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { accountRPC } from "../src/lib/accounts/database";
import { withAccountContext } from "../src/lib/accounts/context";
import type { Account } from "../src/domain/accounts";
import { withInference } from "../src/ai/inferenceContext";
import type { InferenceRequest, InferenceResult } from "../src/ai/inference";
import { processProfessorMessage } from "../src/application/professorConversation";
import { getConversation, type Conversation } from "../src/application/conversations";
import { reviewAccountability } from "../src/application/accountabilityReview";
import { workersAIText } from "../src/ai/workersAIResponse";
import { parseTelegramUpdate, splitTelegramText } from "../src/omnipresence/policy";

type Env = {
  AI: { run(model: string, input: Record<string, unknown>): Promise<{ response?: string; usage?: { prompt_tokens?: number; completion_tokens?: number } }> };
  TELEGRAM_BOT_TOKEN: string; TELEGRAM_WEBHOOK_SECRET: string;
  TELEGRAM_SETUP_USER_ID: string; TELEGRAM_SETUP_CHAT_ID: string;
  HEISENBERG_WORKER_SECRET: string; HEISENBERG_WORKERS_AI_FREE_VERIFIED: string;
  HEISENBERG_WEB_URL?: string; HEISENBERG_SERVICE_NAME?: string;
  HEISENBERG_ACCOUNTABILITY_READY?: string;
};
type Context = { waitUntil(promise: Promise<unknown>): void };
const MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
export function inferenceFailureCode(error: unknown) {
  const message = error && typeof error === "object" && "message" in error && typeof error.message === "string" ? error.message : "";
  if (/quota|neurons|daily limit|rate limit|too many requests/i.test(message)) return "provider_quota";
  if (/context|token.*limit|maximum.*token|too long|input.*large/i.test(message)) return "provider_context_limit";
  if (/timeout|timed out|abort/i.test(message)) return "provider_timeout";
  if (/Free AI unavailable/i.test(message)) return "free_allocation_disabled";
  if (/Invalid context/i.test(message)) return "invalid_context";
  if (/Incomplete inference/i.test(message)) return "incomplete_response";
  const code = /(?:error|code)[:\s]+(\d{3,6})\b/i.exec(message)?.[1];
  return code ? `provider_error_${code}` : "provider_unavailable";
}
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
function equal(a: string | null, b: string) {
  if (!a || !b || b.length < 32 || a.length > 300) return false;
  return timingSafeEqual(Buffer.from(hash(a)), Buffer.from(hash(b)));
}
async function boundedJson(request: Request, max = 130000): Promise<unknown> {
  if (Number(request.headers.get("content-length")) > max) throw Error("Body limit");
  if (!request.body) throw Error("Missing body");
  const reader = request.body.getReader(), decoder = new TextDecoder();
  let text = "", size = 0;
  try { while (true) { const part = await reader.read(); if (part.done) break; size += part.value.byteLength; if (size > max) throw Error("Body limit"); text += decoder.decode(part.value, { stream: true }); } return JSON.parse(text + decoder.decode()); }
  finally { await reader.cancel().catch(() => {}); }
}
async function inference(env: Env, request: InferenceRequest): Promise<InferenceResult> {
  if (env.HEISENBERG_WORKERS_AI_FREE_VERIFIED !== "true") throw Error("Free AI unavailable");
  if (typeof request.system !== "string" || typeof request.input !== "string" || Buffer.byteLength(request.system + request.input) > 120000) throw Error("Invalid context");
  const start = Date.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const data = await Promise.race([
    env.AI.run(MODEL, { messages: [{ role: "system", content: request.system }, { role: "user", content: request.input }], max_tokens: 2048 }),
    new Promise<never>((_, reject) => { timer = setTimeout(() => reject(Error("Inference timeout")), 20000); }),
  ]).finally(() => clearTimeout(timer));
  const responseText = workersAIText(data);
  if (!responseText || responseText.length > 64000) {
    const error = new Error("Incomplete inference") as Error & { diagnostic?: unknown };
    error.diagnostic = { fields: Object.keys(data), responseType: typeof data.response, characters: data.response?.length ?? 0, inputTokens: data.usage?.prompt_tokens, outputTokens: data.usage?.completion_tokens };
    throw error;
  }
  return { text: responseText, provider: "workers_ai", model: MODEL, elapsedMs: Date.now() - start, inputTokens: data.usage?.prompt_tokens, outputTokens: data.usage?.completion_tokens };
}
async function deliver(env: Env, limit = 8) {
  const worker = hash(env.HEISENBERG_WORKER_SECRET);
  for (let n = 0; n < limit; n++) {
    const lease = randomBytes(32).toString("hex");
    const item = await accountRPC<{ id: string; chatId: string; text: string } | null>("hb_omni_delivery_claim", { p_worker: worker, p_lease: lease });
    if (!item) return;
    let outcome = "uncertain", receipt: number | null = null, retry = 60;
    try {
      const response = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: item.chatId, text: item.text, protect_content: true, link_preview_options: { is_disabled: true } }), signal: AbortSignal.timeout(10000) });
      const result = await response.json() as { ok?: boolean; result?: { message_id?: number }; error_code?: number; parameters?: { retry_after?: number } };
      if (response.ok && result.ok && Number.isSafeInteger(result.result?.message_id)) { outcome = "delivered"; receipt = result.result!.message_id!; }
      else if (result.error_code === 429) { outcome = "retry"; retry = result.parameters?.retry_after || 60; }
      else if (result.error_code && result.error_code >= 400 && result.error_code < 500) outcome = "dead";
      // Network and server failures may have delivered. Do not replay blindly.
    } catch { /* Persist uncertain, without logging Telegram's token-bearing URL. */ }
    await accountRPC("hb_omni_delivery_finish", { p_worker: worker, p_id: item.id, p_lease: lease, p_outcome: outcome, p_message_id: receipt, p_retry_seconds: retry });
  }
}
async function drain(env: Env, count = 2) {
  const worker = hash(env.HEISENBERG_WORKER_SECRET);
  for (let n = 0; n < count; n++) {
    const lease = randomBytes(32).toString("hex");
    const claimed = await accountRPC<{ job: { id: string; kind: string; payload: { threadId: string; message?: string } }; account: Account } | null>("hb_omni_claim", { p_worker: worker, p_lease: lease });
    if (!claimed) { await deliver(env); break; }
    const { job, account } = claimed, proof = { p_session: job.id, p_digest: lease };
    let success = false;
    const started=Date.now();
    try {
      if (account.id !== "owner" || account.account_type !== "ADMIN") throw Error("Owner admin required");
      await withAccountContext({ actor: "cloud", account, sessionId: job.id, sessionDigest: lease }, () => withInference(request => inference(env, request), async () => {
        const info = await accountRPC<{ threadId: string; mirrorAfter: string; chatId:string }>("hb_omni_job_info", proof);
        if (job.payload.threadId !== info.threadId) throw Error("Conversation changed");
        let replyThread;
        let reviewedThread: Conversation | undefined;
        if (job.kind === "inbound") {
          let typing=true;
          let timer:ReturnType<typeof setTimeout>|undefined;
          const pulse=()=>{if(!typing)return;void sendTyping(env,info.chatId);timer=setTimeout(pulse,4000);};
          pulse();
          try { replyThread=(await processProfessorMessage({ threadId: info.threadId, requestId: job.id, message: job.payload.message!, mode: "fast" })).thread; }
          finally { typing=false;clearTimeout(timer); }
        }
        if ((job.kind === "sync" || job.kind === "review") && env.HEISENBERG_ACCOUNTABILITY_READY === "true") {
          // Review failures must not block ordinary web/Telegram conversation mirroring.
          try { const sent=await reviewAccountability(info.threadId, undefined, snapshot => { reviewedThread = snapshot; });await accountRPC("hb_omni_review_result",{...proof,p_outcome:sent?"sent":"not_needed"}); } catch (error) { reviewedThread=undefined;const code=inferenceFailureCode(error);console.log(JSON.stringify({event:"accountability_review_failed",code}));await accountRPC("hb_omni_review_result",{...proof,p_outcome:"failed",p_code:code}).catch(()=>{}); }
        }
        if (job.kind === "review") return;
        const thread = replyThread ?? reviewedThread ?? await getConversation(info.threadId);
        const messages=[];
        let through=info.mirrorAfter;
        for (const message of thread.messages) {
          if (message.proactive || message.status !== "sent" || Date.parse(message.createdAt) <= Date.parse(info.mirrorAfter) || (message.role === "user" && message.source === "telegram")) continue;
          const text = `${message.role === "user" ? "You · web" : "Professor"}\n\n${message.content}`;
          messages.push({key:`message:${thread.id}:${message.id}`,parts:splitTelegramText(text)});
          if(Date.parse(message.createdAt)>Date.parse(through))through=message.createdAt;
        }
        await accountRPC("hb_omni_mirror",{...proof,p_thread:thread.id,p_messages:messages,p_through:through,p_metrics:{processingMs:Date.now()-started,kind:job.kind}});
      }));
      success = true;
    } catch (error) {
      const code = error && typeof error === "object" && "code" in error && typeof error.code === "string" && /^[A-Z0-9]{5}$/.test(error.code) ? error.code : "processing_unavailable";
      console.log(JSON.stringify({ event: "job_failed", kind: job.kind, code }));
      if(job.kind==="inbound")await accountRPC("hb_omni_enqueue",{...proof,p_key:`failure:${job.id}`,p_parts:["I couldn't finish that reply. Your message is saved and I'll retry in the background. You can add more context, or send /stop to cancel."],p_proactive:false}).catch(()=>{});
    }
    await accountRPC("hb_omni_finish", { ...proof, p_success: success });
    await deliver(env,2);
  }
}
async function safeDrain(env: Env, count = 2) { try { await drain(env, count); } catch { console.log('{"event":"transport_unavailable"}'); } }
async function sendTyping(env:Env,chatId:string) {
  try { await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendChatAction`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:chatId,action:"typing"}),signal:AbortSignal.timeout(2000)}); } catch { /* Typing must never prevent a reply. */ }
}
export default {
  async fetch(request: Request, env: Env, ctx: Context): Promise<Response> {
    const path = new URL(request.url).pathname;
    if (path === "/health" && request.method === "GET") return Response.json({ service: env.HEISENBERG_SERVICE_NAME || "heisenberg-staging", transport: "telegram", accountLinkRequired: true });
    if (request.method !== "POST") return new Response("Not found", { status: 404 });
    if (path === "/telegram") {
      if (!equal(request.headers.get("x-telegram-bot-api-secret-token"), env.TELEGRAM_WEBHOOK_SECRET)) return new Response("Unauthorized", { status: 401 });
      try {
        const update = parseTelegramUpdate(await boundedJson(request, 24000));
        if (!update) { console.log('{"event":"telegram_ingress","reason":"unsupported_update"}'); return Response.json({ ok: true }); }
        if (update.userId !== env.TELEGRAM_SETUP_USER_ID || update.chatId !== env.TELEGRAM_SETUP_CHAT_ID) { console.log('{"event":"telegram_ingress","reason":"private_chat_mismatch"}'); return Response.json({ ok: true }); }
        const start = /^\/start(?:@HEISENBERG77_BOT)? (HB_[a-f0-9]{48})$/.exec(update.text);
        if (update.text.startsWith("/start") && !start) {
          console.log('{"event":"telegram_ingress","reason":"start_without_link_code"}');
          const connect = new URL("/connect/telegram", env.HEISENBERG_WEB_URL || "http://127.0.0.1:3100").href;
          const response = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: update.chatId, text: `This private chat is reachable, but /start alone does not link Heisenberg. Open ${connect}, create a private linking code, then copy the full Telegram linking command and send it here. Never send your Golden Key here.`, protect_content: true }), signal: AbortSignal.timeout(10000) });
          if (!response.ok) throw Error("Start guidance unavailable");
          return Response.json({ ok: true });
        }
        const accepted = await accountRPC<{ accepted: boolean }>("hb_telegram_receive", { p_update: update.updateId, p_user: update.userId, p_chat: update.chatId, p_text: update.text, p_link_digest: start ? hash(start[1]) : null });
        console.log(JSON.stringify({ event: "telegram_ingress", reason: accepted.accepted ? "accepted" : "not_linked_or_expired" }));
        if (accepted.accepted) ctx.waitUntil((async()=>{await sendTyping(env,update.chatId);await new Promise(resolve=>setTimeout(resolve,2200));await safeDrain(env,3);})());
        return Response.json({ ok: true });
      } catch { return Response.json({ error: "Storage temporarily unavailable" }, { status: 503 }); }
    }
    if (!equal(request.headers.get("authorization"), `Bearer ${env.HEISENBERG_WORKER_SECRET}`)) return new Response("Unauthorized", { status: 401 });
    if (path === "/ready") {
      try { const authorized = await accountRPC<boolean>("hb_omni_worker", { p_digest: hash(env.HEISENBERG_WORKER_SECRET) }); return Response.json({ databaseAuthorized: authorized }, { status: authorized ? 200 : 503 }); }
      catch { return Response.json({ databaseAuthorized: false }, { status: 503 }); }
    }
    if (path === "/wake") { ctx.waitUntil((async () => { try { await accountRPC("hb_omni_tick", { p_worker: hash(env.HEISENBERG_WORKER_SECRET) }); await safeDrain(env); } catch { /* Cron recovers. */ } })()); return Response.json({ accepted: true }); }
    if (path === "/inference") {
      try { return Response.json(await inference(env, await boundedJson(request) as InferenceRequest)); }
      catch (error) { return Response.json({ error: "Free AI unavailable", code: inferenceFailureCode(error), diagnostic: error instanceof Error ? (error as Error & { diagnostic?: unknown }).diagnostic : undefined }, { status: 503 }); }
    }
    return new Response("Not found", { status: 404 });
  },
  async scheduled(_event: unknown, env: Env, ctx: Context) {
    ctx.waitUntil((async () => { try { await accountRPC("hb_omni_tick", { p_worker: hash(env.HEISENBERG_WORKER_SECRET) }); await drain(env, 6); } catch { console.log('{"event":"scheduled_transport_unavailable"}'); } })());
  },
};
