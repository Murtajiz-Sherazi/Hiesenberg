// Authenticated, narrow proxy. Ollama itself remains loopback-only.
import { createServer } from "node:http";
import { randomBytes, createHash, timingSafeEqual } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
const file=".env.ollama.bridge";
if(!existsSync(file))writeFileSync(file,`OLLAMA_SERVICE_TOKEN=${randomBytes(48).toString("hex")}\nOLLAMA_MODEL=gemma3:4b\n`,{flag:"wx",mode:0o600});
const config=Object.fromEntries(readFileSync(file,"utf8").split(/\r?\n/).filter(Boolean).map(l=>[l.slice(0,l.indexOf("=")),l.slice(l.indexOf("=")+1)]));
if(!/^[a-f0-9]{96}$/.test(config.OLLAMA_SERVICE_TOKEN||"")||config.OLLAMA_MODEL!=="gemma3:4b")throw Error("Strong private bridge configuration required.");
const digest=v=>createHash("sha256").update(v).digest();
let busy=false;
const server=createServer(async(req,res)=>{
 const auth=req.headers.authorization||"";
 if(auth.length>250||!timingSafeEqual(digest(auth),digest("Bearer "+config.OLLAMA_SERVICE_TOKEN))){res.writeHead(401).end();return;}
 if(req.method==="GET"&&req.url==="/api/tags"){
  try{const ready=await fetch("http://127.0.0.1:11435/api/version",{signal:AbortSignal.timeout(1000)});res.writeHead(ready.ok?200:503,{"Content-Type":"application/json"}).end(JSON.stringify({models:[{name:config.OLLAMA_MODEL}]}));}catch{res.writeHead(503).end();}return;
 }
 if(req.method!=="POST"||req.url!=="/api/chat"){res.writeHead(404).end();return;}
 if(busy){res.writeHead(429,{"Retry-After":"5"}).end();return;}
 busy=true;const abort=new AbortController();res.on("close",()=>abort.abort());
 try{
  const parts=[];let size=0;for await(const part of req){size+=part.length;if(size>130000)throw Error("Body limit");parts.push(part);}
  const body=JSON.parse(Buffer.concat(parts).toString("utf8"));
  if(body.model!==config.OLLAMA_MODEL||body.stream!==true||!Array.isArray(body.messages)||body.messages.length>30||body.messages.some(m=>!m||!["system","user","assistant"].includes(m.role)||typeof m.content!=="string"))throw Error("Invalid request");
  const upstream=await fetch("http://127.0.0.1:11435/api/chat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({model:config.OLLAMA_MODEL,messages:body.messages,stream:true,keep_alive:"2m",options:{num_predict:1024,num_ctx:32768}}),signal:AbortSignal.any([abort.signal,AbortSignal.timeout(22000)])});
  if(!upstream.ok||!upstream.body){res.writeHead(503).end();return;}
  res.writeHead(200,{"Content-Type":"application/x-ndjson","Cache-Control":"no-store"});
  await pipeline(Readable.fromWeb(upstream.body),res);
 }catch{if(!res.headersSent)res.writeHead(503).end();else res.destroy();}
 finally{busy=false;}
});
server.listen(11436,"127.0.0.1",()=>console.log("Authenticated Ollama bridge listening on loopback port 11436."));
const tunnel=spawn("C:/Users/syeds/Heisenberg/artifacts/tools/cloudflared.exe",["tunnel","--url","http://127.0.0.1:11436","--no-autoupdate","--protocol","http2"],{windowsHide:true,stdio:["ignore","pipe","pipe"]});
let registered=false;
function inspect(chunk){const match=String(chunk).match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);if(match&&!registered){registered=true;const updated=readFileSync(file,"utf8").replace(/^OLLAMA_BASE_URL=.*\r?\n?/m,"");writeFileSync(file,updated.trimEnd()+`\nOLLAMA_BASE_URL=${match[0]}\n`,{mode:0o600});console.log("Authenticated HTTPS bridge ready; endpoint saved in ignored configuration.");}}
tunnel.stdout.on("data",inspect);tunnel.stderr.on("data",inspect);
tunnel.on("error",()=>{console.error("Tunnel could not start; live service must use fallback.");server.close();process.exitCode=1;});
server.on("error",()=>{console.error("Bridge port unavailable; no service was exposed.");tunnel.kill();process.exitCode=1;});
tunnel.on("exit",()=>{console.log("Tunnel stopped; cloud fallback remains available.");server.close();});
process.on("SIGINT",()=>{tunnel.kill();server.close();});
