// Operator-only, Windows user-encrypted application snapshot. Never prints private records or credentials.
const fs=require('node:fs');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const assert=require('node:assert/strict');
const {PGlite}=require('@electric-sql/pglite');
async function main(){
 if(process.platform!=='win32')throw Error('This backup uses Windows CurrentUser DPAPI.');
 process.loadEnvFile('.env.local');
 if(process.env.SUPABASE_URL!=='https://xcwzyqbkpomglhdwxayn.supabase.co')throw Error('Unexpected production project.');
 const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 const response=await fetch(process.env.SUPABASE_URL+'/rest/v1/heisenberg_state?select=account_id,revision,data,updated_at',{headers:{apikey:key,Authorization:'Bearer '+key},cache:'no-store',signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw Error('Owner snapshot fetch failed.');
 const rows=await response.json();
 if(rows.length!==1||rows[0].account_id!=='owner')throw Error('Unexpected workspace mapping.');
 const payload=Buffer.from(JSON.stringify({format:1,createdAt:new Date().toISOString(),project:'xcwzyqbkpomglhdwxayn',rows,schema:fs.readFileSync('supabase/schema.sql','utf8')}));
 fs.mkdirSync('artifacts/backups',{recursive:true});
 const filename='artifacts/backups/owner-'+Date.now()+'.dpapi';
 const write=spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',path.resolve('scripts/protect-backup.ps1'),'protect',path.resolve(filename)],{input:payload,encoding:null});
 if(write.status!==0)throw Error('Encrypted backup creation failed; output suppressed.');
 const read=spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',path.resolve('scripts/protect-backup.ps1'),'unprotect',path.resolve(filename)],{encoding:null,maxBuffer:64*1024*1024});
 if(read.status!==0||!payload.equals(read.stdout))throw Error('Encrypted backup verification failed.');
 const restored=JSON.parse(read.stdout.toString());
 const db=new PGlite();
 try{
  await db.exec('create role anon;create role authenticated;create role service_role;');
  await db.exec(restored.schema);
  const row=restored.rows[0];
  await db.query('update public.heisenberg_state set data=$1,revision=$2,updated_at=$3 where account_id=$4',[row.data,row.revision,row.updated_at,row.account_id]);
  for(const migration of ['supabase/migrations/20261020_accounts.sql','supabase/migrations/20261023203523_account_session_expiry.sql']){
   await db.exec(fs.readFileSync(migration,'utf8'));await db.exec(fs.readFileSync(migration,'utf8'));
  }
  const after=(await db.query("select revision,data from public.heisenberg_state where account_id='owner'")).rows[0];
  assert.equal(after.revision,row.revision);assert.deepEqual(after.data,row.data);
  assert.ok((await db.query("select owner_digest=encode(sha256(convert_to(data::text,'UTF8')),'hex') as preserved from public.hb_migration_audit cross join public.heisenberg_state where account_id='owner'")).rows[0].preserved);
  console.log(JSON.stringify({encryptedBackup:filename,revision:row.revision,encryptedBytes:fs.statSync(filename).size,sha256:createHash('sha256').update(fs.readFileSync(filename)).digest('hex'),restoreVerified:true,migrationsIdempotent:true}));
 }finally{await db.close();}
}
main().catch(()=>{console.error('Backup or restore verification failed; private details suppressed.');process.exitCode=1;});
