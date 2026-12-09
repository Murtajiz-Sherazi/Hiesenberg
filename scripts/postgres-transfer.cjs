// Data-only transfer: SQL embedded in downloaded backups is never executed.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const assert=require('node:assert/strict');
const TABLES=new Set(['hb_account_security','hb_accounts','hb_admin_audit','hb_admin_confirmations','hb_credentials','hb_migration_audit','hb_omni_jobs','hb_omni_outbox','hb_omni_reviews','hb_omni_runtime','hb_omni_settings','hb_omni_updates','hb_sessions','hb_telegram_codes','hb_telegram_links','hb_usage','hb_rate_limits','heisenberg_state']);
const quote=id=>{if(!/^[a-z_]+$/.test(id))throw Error('Invalid identifier');return '"'+id+'"';};
function decode(value){return value==='\\N'?null:value.replace(/\\([0-7]{1,3}|x[0-9a-fA-F]{1,2}|[\s\S])/g,(_,c)=>{
 if(/^[0-7]+$/.test(c))return String.fromCharCode(parseInt(c,8));
 if(/^x[0-9a-fA-F]+$/.test(c))return String.fromCharCode(parseInt(c.slice(1),16));
 return ({b:'\b',f:'\f',n:'\n',r:'\r',t:'\t',v:'\v','\\':'\\'})[c]??c;
});}
function parseArchive(archive){
 const text=zlib.gunzipSync(archive).toString('utf8');
 const tables=[...text.matchAll(/^COPY public\.([a-z_]+) \(([^\n]+)\) FROM stdin;\r?\n([\s\S]*?)^\\\.\r?$/gm)].filter(m=>TABLES.has(m[1])).map(m=>({name:m[1],columns:m[2].split(', ').map(c=>c.replaceAll('"','')),rows:m[3].replace(/\r?\n$/,'').split(/\r?\n/).filter(Boolean).map(line=>line.split('\t').map(decode))}));
 if(!tables.some(t=>t.name==='heisenberg_state'&&t.rows.length)||!tables.some(t=>t.name==='hb_accounts'&&t.rows.length))throw Error('Required application data missing.');
 if(new Set(tables.map(t=>t.name)).size!==tables.length)throw Error('Duplicate backup tables.');
 return tables;
}
async function restoreApplication(db,tables){
 for(const t of tables){if(!TABLES.has(t.name)||!t.columns.length)throw Error('Unknown table.');t.columns.forEach(quote);if(t.rows.some(row=>row.length!==t.columns.length))throw Error('Backup row width mismatch.');}
 const existing=await db.query("select tablename from pg_tables where schemaname='public' and (tablename like 'hb\\_%' escape '\\' or tablename='heisenberg_state')");
 if(existing.rows.length)throw Error('Target already contains application tables. Refusing overwrite.');
 await db.exec('begin');
 try{
  await db.exec("do $$begin if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin;end if;if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin;end if;if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role nologin;end if;end$$;");
  await db.exec(fs.readFileSync('supabase/schema.sql','utf8'));
  for(const file of fs.readdirSync('supabase/migrations').filter(f=>f.endsWith('.sql')).sort())await db.exec(fs.readFileSync(path.join('supabase/migrations',file),'utf8').replace(/^(?:begin|commit);\s*$/gm,''));
  // Only seed rows created above are removed. Existing targets were rejected first.
  await db.exec('truncate '+[...TABLES].map(t=>'public.'+quote(t)).join(',')+' cascade');
  const rank=t=>t.name==='hb_accounts'?0:t.name==='hb_sessions'?1:2;
  const counts={};
  for(const table of [...tables].sort((a,b)=>rank(a)-rank(b))){
   for(let offset=0;offset<table.rows.length;offset+=40){
    const values=[],batch=table.rows.slice(offset,offset+40);
    const tuples=batch.map(row=>'('+row.map(value=>{values.push(value);return '$'+values.length;}).join(',')+')').join(',');
    await db.query('insert into public.'+quote(table.name)+'('+table.columns.map(quote).join(',')+') overriding system value values '+tuples,values);
   }
   counts[table.name]=(await db.query('select count(*)::int as n from public.'+quote(table.name))).rows[0].n;
   assert.equal(counts[table.name],table.rows.length);
  }
  const workspaces=tables.find(t=>t.name==='heisenberg_state');
  for(const row of workspaces.rows){const id=row[workspaces.columns.indexOf('account_id')],expected=JSON.parse(row[workspaces.columns.indexOf('data')]);assert.deepEqual((await db.query('select data from public.heisenberg_state where account_id=$1',[id])).rows[0].data,expected);}
  const sequences=(await db.query("select table_name,column_name,pg_get_serial_sequence(format('%I.%I',table_schema,table_name),column_name) as seq from information_schema.columns where table_schema='public' and (is_identity='YES' or column_default like 'nextval%')")).rows;
  for(const row of sequences)await db.query('select setval($1::regclass,greatest(coalesce(max('+quote(row.column_name)+'),0),1),coalesce(max('+quote(row.column_name)+'),0)>0) from public.'+quote(row.table_name),[row.seq]);
  await db.exec('commit');return {tableCounts:counts,workspaceContentsVerified:true};
 }catch(error){await db.exec('rollback');throw error;}
}
module.exports={parseArchive,restoreApplication,decode};
