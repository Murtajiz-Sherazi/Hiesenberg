const fs=require('node:fs'),{Client}=require('@neondatabase/serverless');
const parse=file=>Object.fromEntries(fs.readFileSync(file,'utf8').split(/\r?\n/).filter(l=>l&&!l.startsWith('#')&&l.includes('=')).map(l=>{const i=l.indexOf('=');return[l.slice(0,i),l.slice(i+1).replace(/^(["'])(.*)\1$/,'$2')];}));
async function main(){
 const config=parse('.env.neon.admin.local'),verified=JSON.parse(fs.readFileSync('artifacts/neon-live-acceptance.json','utf8'));
 if(config.NEON_PROJECT_ID!=='summer-night-07590199'||!verified.liveAIReply||!verified.ownerDataUnchanged)throw Error('Verified isolated acceptance required');
 const client=new Client({connectionString:config.DATABASE_URL,connectionTimeoutMillis:15000});await client.connect();
 try{
  await client.query('begin');
  const before=(await client.query("select account_id,encode(sha256(convert_to(data::text,'UTF8')),'hex') as digest from heisenberg_state order by account_id")).rows;
  // Retain history and delivery receipts, but never replay old queued work after migration.
  const jobs=await client.query("update hb_omni_jobs set status='dead',last_error='Recovered migration: stale queued work held for review.',lease_digest=null,lease_until=null where status in ('queued','running','failed')");
  const queued=await client.query("update hb_omni_outbox set status='dead',last_error='Recovered migration: stale unsent delivery held for review.' where status='queued'");
  const uncertain=await client.query("update hb_omni_outbox set status='uncertain',last_error='Recovered migration: prior send outcome unknown; do not replay.' where status='sending'");
  await client.query('update hb_sessions set revoked_at=now() where revoked_at is null');
  const after=(await client.query("select account_id,encode(sha256(convert_to(data::text,'UTF8')),'hex') as digest from heisenberg_state order by account_id")).rows;
  if(JSON.stringify(before)!==JSON.stringify(after))throw Error('Workspace changed during transport preparation');
  await client.query('commit');
  fs.writeFileSync('artifacts/neon-cutover-ready.json',JSON.stringify({projectId:config.NEON_PROJECT_ID,ready:true,workspaceDigestsUnchanged:true,oldJobsHeld:jobs.rowCount,oldQueuedDeliveriesHeld:queued.rowCount,uncertainSendsPreserved:uncertain.rowCount,preparedAt:new Date().toISOString()},null,2));
  console.log('Cutover ready: saved workspaces unchanged; old queued work held; delivery receipts preserved; fresh login required.');
 }catch(error){await client.query('rollback');throw error;}finally{await client.end();}
}
main().catch(()=>{console.error('Cutover preparation failed; private details suppressed.');process.exitCode=1;});
