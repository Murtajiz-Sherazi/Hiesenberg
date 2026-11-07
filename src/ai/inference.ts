import { requestGemini, GeminiServiceError } from "@/ai/geminiTransport";
import { boundInference } from "./inferenceContext";
export type InferenceRequest = { system: string; input: string; mode?: "fast" | "balanced" | "deep"; task?: "routine" | "general" };
export type InferenceResult = {
  text: string; model: string; provider: "gemini" | "ollama" | "workers_ai";
  elapsedMs: number; firstTokenMs?: number; inputTokens?: number; outputTokens?: number;
};
function readable(data: { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> }) {
  return (data.candidates || []).flatMap(c=>c.content?.parts || []).map(p=>p.text || "").join("").trim();
}
export async function runInference(request: InferenceRequest): Promise<InferenceResult> {
  if(Buffer.byteLength(request.system+request.input,"utf8")>120000)throw new GeminiServiceError(400,"AI context is too large. Narrow the selected conversation or goal.");
  const adapter = boundInference();
  if (adapter) return adapter(request);
  const provider = process.env.HEISENBERG_AI_PROVIDER || "gemini";
  if (provider !== "hybrid") return providerInference(request, provider);
  // One completed inference enters the action engine; providers never execute actions.
  // Explicit balanced/deep requests go directly to Gemini.
  if (request.task !== "routine" || (request.mode && request.mode !== "fast")) return providerInference(request, "gemini");
  try {
    const base = process.env.OLLAMA_BASE_URL;
    if (!base) throw Error("Ollama unavailable");
    const endpoint = new URL(base);
    const local = process.env.NODE_ENV !== "production" && ["localhost","127.0.0.1","[::1]"].includes(endpoint.hostname);
    if (endpoint.username || endpoint.password || endpoint.search || (!local && (endpoint.protocol !== "https:" || (process.env.OLLAMA_SERVICE_TOKEN || "").length < 32))) throw Error("Secure Ollama unavailable");
    const ready = await fetch(new URL("api/tags", base.endsWith("/") ? base : base + "/"), { headers: process.env.OLLAMA_SERVICE_TOKEN ? { Authorization: `Bearer ${process.env.OLLAMA_SERVICE_TOKEN}` } : {}, signal: AbortSignal.timeout(2500) });
    if (!ready.ok) throw Error("Ollama unavailable");
    return await providerInference(request, "ollama");
  } catch {
    // No model response has reached the action engine, so fallback cannot duplicate writes.
    return providerInference(request, "gemini");
  }
}
async function providerInference(request: InferenceRequest, provider: string): Promise<InferenceResult> {
  const start=Date.now();
  if(Buffer.byteLength(request.system+request.input,"utf8")>120000)throw new GeminiServiceError(400,"AI context is too large. Narrow the selected conversation or goal.");
  if(provider==="gemini") {
    if(process.env.HEISENBERG_FREE_ONLY==="true" && process.env.HEISENBERG_GEMINI_FREE_VERIFIED!=="true")throw new GeminiServiceError(503,"Free-only mode is enabled. Gemini's free entitlement has not been verified; no provider call was made.");
    const key=process.env.GEMINI_API_KEY;if(!key)throw new GeminiServiceError(503,"The AI provider is not configured.");
    const model=process.env.GEMINI_MODEL || "gemini-3.5-flash";
    const {data,model:usedModel}=await requestGemini(model,key,{
      generationConfig:{maxOutputTokens:4096,...(model.startsWith("gemini-3")?{thinkingConfig:{thinkingLevel:request.mode==="deep"?"high":request.mode==="balanced"?"medium":"low"}}:{})},
      system_instruction:{parts:[{text:request.system}]},contents:[{role:"user",parts:[{text:request.input}]}],
    });
    const text=readable(data);if(!text)throw new GeminiServiceError();
    return{text,model:usedModel,provider:"gemini",elapsedMs:Date.now()-start};
  }
  if(provider==="workers_ai") {
    if(process.env.HEISENBERG_WORKERS_AI_FREE_VERIFIED!=="true")throw new GeminiServiceError(503,"The free cloud AI allocation has not been verified; no inference was started.");
    const base=process.env.HEISENBERG_AI_GATEWAY_URL,key=process.env.HEISENBERG_WORKER_SECRET;
    if(!base||!key||key.length<32||new URL(base).protocol!=="https:")throw new GeminiServiceError(503,"Secure cloud AI gateway is not configured.");
    const response=await fetch(new URL("/inference",base),{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${key}`},body:JSON.stringify(request),signal:AbortSignal.timeout(45000)});
    if(!response.ok)throw new GeminiServiceError(response.status===429?429:503,"The free cloud AI service is unavailable or its quota is exhausted. No paid fallback was used.");
    const data=await response.json() as {text?:unknown;model?:unknown;inputTokens?:number;outputTokens?:number};
    if(typeof data.text!=="string"||!data.text.trim()||data.text.length>64000||typeof data.model!=="string")throw new GeminiServiceError();
    return{text:data.text,model:data.model,provider:"workers_ai",elapsedMs:Date.now()-start,inputTokens:data.inputTokens,outputTokens:data.outputTokens};
  }
  if(provider!=="ollama")throw new GeminiServiceError(503,"Unknown AI provider configuration.");
  const base=process.env.OLLAMA_BASE_URL,token=process.env.OLLAMA_SERVICE_TOKEN,model=process.env.OLLAMA_MODEL;
  if(!base||!model)throw new GeminiServiceError(503,"Cloud Ollama is not configured. No laptop dependency or paid server was enabled.");
  const url=new URL(base);
  const local=process.env.NODE_ENV!=="production"&&["localhost","127.0.0.1","[::1]"].includes(url.hostname);
  if(url.username||url.password||url.search||(!local&&(url.protocol!=="https:"||!token||token.length<32)))throw new GeminiServiceError(503,"Ollama requires an authenticated HTTPS service; public unauthenticated endpoints are refused.");
  if(process.env.HEISENBERG_FREE_ONLY==="true"&&process.env.OLLAMA_FREE_CONFIRMED!=="true")throw new GeminiServiceError(503,"The Ollama service's free resource allocation has not been verified.");
  const response=await fetch(new URL("api/chat",base.endsWith("/")?base:base+"/"),{method:"POST",headers:{"Content-Type":"application/json",...(token?{Authorization:`Bearer ${token}`}:{})},body:JSON.stringify({model,stream:true,messages:[{role:"system",content:request.system},{role:"user",content:request.input}],options:{num_predict:4096,num_ctx:32768}}),signal:AbortSignal.timeout(process.env.HEISENBERG_AI_PROVIDER === "hybrid" ? 18000 : 45000)});
  if(!response.ok||!response.body)throw new GeminiServiceError(response.status===429?429:503,"Ollama is unavailable or overloaded. Please retry later.");
  const reader=response.body.getReader(),decoder=new TextDecoder();let buffer="",text="",firstTokenMs:number|undefined,done=false,inputTokens:number|undefined,outputTokens:number|undefined;
  const consume=(line:string)=>{
    if(!line.trim())return;const part=JSON.parse(line) as {message?:{content?:string};done?:boolean;error?:unknown;prompt_eval_count?:number;eval_count?:number};
    if(part.error)throw new GeminiServiceError();
    if(typeof part.message?.content==="string"&&part.message.content){firstTokenMs??=Date.now()-start;text+=part.message.content;}
    if(text.length>64000)throw new GeminiServiceError();
    if(part.done){if((part as {done_reason?:string}).done_reason==="length")throw new GeminiServiceError();done=true;inputTokens=part.prompt_eval_count;outputTokens=part.eval_count;}
  };
  try{while(true){const chunk=await reader.read();if(chunk.done)break;buffer+=decoder.decode(chunk.value,{stream:true});if(buffer.length>131072)throw new GeminiServiceError();const lines=buffer.split("\n");buffer=lines.pop()||"";for(const line of lines)consume(line);}consume(buffer+decoder.decode());}
  catch{await reader.cancel().catch(()=>{});throw new GeminiServiceError(503,"Ollama streaming was interrupted. No actions were executed from the incomplete response.");}
  if(!done||!text.trim())throw new GeminiServiceError();
  return{text,model,provider:"ollama",elapsedMs:Date.now()-start,firstTokenMs,inputTokens,outputTokens};
}
