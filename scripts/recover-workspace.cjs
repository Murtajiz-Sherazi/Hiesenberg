// Restore data only into a NEW local database. Never executes SQL from the download.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const {createHash}=require('node:crypto'),{spawnSync}=require('node:child_process');
const assert=require('node:assert/strict');
const {PGlite}=require('@electric-sql/pglite');
let phase='archive';
const decode=value=>value==='\\N'?null:value.replace(/\\([0-7]{1,3}|x[0-9a-fA-F]{1,2}|[\s\S])/g,(_,c)=>{
 if(/^[0-7]+$/.test(c))return String.fromCharCode(parseInt(c,8));
 if(/^x[0-9a-fA-F]+$/.test(c))return String.fromCharCode(parseInt(c.slice(1),16));
 return ({b:'\b',f:'\f',n:'\n',r:'\r',t:'\t',v:'\v','\\':'\\'})[c]??c;
});
async function main(){
 const source=process.argv[2],root=path.resolve(process.argv[3]||'');
 if(!source || root.toLowerCase()!=='e:\\hiesenberg data saved')throw Error('Use the approved E: backup folder.');
 const archive=fs.readFileSync(source),sha=createHash('sha256').update(archive).digest('hex');
 fs.mkdirSync(root,{recursive:true});
 const encrypted=path.join(root,'production-2026-12-07.backup.gz.dpapi');
 if(!fs.existsSync(encrypted)){
  const r=spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',path.resolve('scripts/protect-backup.ps1'),'protect',encrypted],{input:archive,encoding:null});
  if(r.status!==0)throw Error('Encrypted archive preservation failed.');
 }
 const verified=spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',path.resolve('scripts/protect-backup.ps1'),'unprotect',encrypted],{encoding:null,maxBuffer:32*1024*1024});
 if(verified.status!==0 || !archive.equals(verified.stdout))throw Error('Encrypted archive verification failed.');
 const dump=zlib.gunzipSync(archive).toString('utf8');
 const tables=[...dump.matchAll(/^COPY public\.([a-z_]+) \(([^\n]+)\) FROM stdin;\r?\n([\s\S]*?)^\\\.\r?$/gm)]
  .filter(m=>m[1].startsWith('hb_')||m[1]==='heisenberg_state')
  .map(m=>({name:m[1],columns:m[2].split(', ').map(c=>c.replaceAll('"','')),rows:m[3].replace(/\r?\n$/,'').split(/\r?\n/).filter(Boolean).map(line=>line.split('\t').map(decode))}));
 if(!tables.some(t=>t.name==='heisenberg_state'&&t.rows.length))throw Error('Workspace records are absent.');
 const dir=path.join(root,'recovered-db-20261207-verified');
 if(fs.existsSync(dir))throw Error('Local restore directory already exists. Refusing to overwrite it.');
 const db=new PGlite(dir);
 try{
  phase='schema';
  await db.exec('create role anon;create role authenticated;create role service_role;');
  await db.exec(fs.readFileSync('supabase/schema.sql','utf8'));
  for(const file of fs.readdirSync('supabase/migrations').filter(f=>f.endsWith('.sql')).sort())await db.exec(fs.readFileSync(path.join('supabase/migrations',file),'utf8'));
  const quote=id=>{if(!/^[a-z_]+$/.test(id))throw Error('Invalid identifier');return '"'+id+'"';};
  await db.exec('begin;set local session_replication_role=replica;truncate '+tables.map(t=>'public.'+quote(t.name)).join(',')+' cascade;');
  for(const table of tables){
   phase='restore:'+table.name;
   for(let offset=0;offset<table.rows.length;offset+=40){
    const batch=table.rows.slice(offset,offset+40),values=[];
    const sql=batch.map(row=>{if(row.length!==table.columns.length)throw Error('Backup row width mismatch.');return '('+row.map(value=>{values.push(value);return '$'+values.length;}).join(',')+')';}).join(',');
    await db.query('insert into public.'+quote(table.name)+'('+table.columns.map(quote).join(',')+') overriding system value values '+sql,values);
   }
   const count=(await db.query('select count(*)::int as n from public.'+quote(table.name))).rows[0].n;
   assert.equal(count,table.rows.length);
  }
  phase='verify';await db.exec('commit');
  const original=tables.find(t=>t.name==='heisenberg_state');
  for(const row of original.rows){
   const id=row[original.columns.indexOf('account_id')],data=JSON.parse(row[original.columns.indexOf('data')]);
   assert.deepEqual((await db.query('select data from public.heisenberg_state where account_id=$1',[id])).rows[0].data,data);
  }
  // The recovered environment requires fresh login, without changing account keys.
  await db.exec('update public.hb_sessions set revoked_at=now() where revoked_at is null;delete from public.hb_rate_limits;');
  const states=(await db.query('select account_id,updated_at,data from public.heisenberg_state')).rows;
  const counts=Object.fromEntries(tables.map(t=>[t.name,t.rows.length]));
  const summary={archiveSHA256:sha,backupDate:'2026-12-07',restoredAt:new Date().toISOString(),databaseDirectory:dir,tableCounts:counts,workspaceContentsVerified:true,latestWorkspaceUpdate:states.map(r=>r.updated_at).sort().at(-1),goals:states.reduce((n,r)=>n+(r.data.goals?.length||0),0),tasks:states.reduce((n,r)=>n+(r.data.tasks?.length||0),0)};
  fs.writeFileSync(path.join(root,'RECOVERY STATUS.json'),JSON.stringify(summary,null,2));
  console.log(JSON.stringify({restoredTables:tables.length,workspaces:states.length,goals:summary.goals,tasks:summary.tasks,latestWorkspaceUpdate:summary.latestWorkspaceUpdate,archiveEncryptedAndVerified:true,workspaceContentsVerified:true}));
 }finally{await db.close();}
}
main().catch(error=>{console.error(JSON.stringify({phase,code:/^[A-Z0-9]{5}$/.test(error.code||'')?error.code:'local_validation',message:'Local recovery failed; original download and cloud data untouched.'}));process.exitCode=1;});
