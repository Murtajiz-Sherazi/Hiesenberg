const fs=require('node:fs'),{randomBytes}=require('node:crypto');
const {Client,neon}=require('@neondatabase/serverless');
const path=require('node:path');
function requiredRPCs(){
 const files=[];const walk=dir=>{for(const item of fs.readdirSync(dir,{withFileTypes:true})){const file=path.join(dir,item.name);if(item.isDirectory())walk(file);else if(/\.tsx?$/.test(file))files.push(file);}};walk('src');files.push('cloudflare/worker.ts');
 return [...new Set(files.flatMap(file=>[...fs.readFileSync(file,'utf8').matchAll(/["'](hb_[a-z_]+)["']/g)].map(m=>m[1])))];
}
const parse=file=>Object.fromEntries(fs.readFileSync(file,'utf8').split(/\r?\n/).filter(l=>l&&!l.startsWith('#')&&l.includes('=')).map(l=>{const i=l.indexOf('=');return[l.slice(0,i),l.slice(i+1).replace(/^(["'])(.*)\1$/,'$2')];}));
async function main(){
 const config=parse('.env.neon.admin.local');if(config.NEON_PROJECT_ID!=='summer-night-07590199')throw Error('Unexpected project');
 const admin=new Client({connectionString:config.DATABASE_URL,connectionTimeoutMillis:15000});await admin.connect();
 try{
  const exists=(await admin.query("select 1 from pg_roles where rolname='heisenberg_runtime'")).rows.length;
  let runtime;
  if(exists){runtime=parse('.env.neon.production.local');}
  else{
   const password=randomBytes(48).toString('hex');
   await admin.query('begin');
   try {
    await admin.query("create role heisenberg_runtime login password '"+password+"' nosuperuser nocreatedb nocreaterole noreplication nobypassrls noinherit");
    await admin.query('grant connect on database heisenberg to heisenberg_runtime;grant usage on schema public to heisenberg_runtime');
    const functions=(await admin.query("select format('%I.%I(%s)',n.nspname,p.proname,pg_get_function_identity_arguments(p.oid)) as signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname=any($1::text[])",[requiredRPCs()])).rows;
    for(const fn of functions)await admin.query('grant execute on function '+fn.signature+' to heisenberg_runtime');
    await admin.query('commit');
   } catch(error){await admin.query('rollback');throw error;}
   const url=new URL(config.DATABASE_URL);url.username='heisenberg_runtime';url.password=password;url.hostname=url.hostname.replace(/^(ep-[^.]+)\./,'$1-pooler.');
   runtime={HEISENBERG_DATABASE_BACKEND:'neon',DATABASE_URL:url.toString(),HEISENBERG_RATE_LIMIT_BACKEND:'postgres',NEON_PROJECT_ID:config.NEON_PROJECT_ID};
   fs.writeFileSync('.env.neon.production.local',Object.entries(runtime).map(([k,v])=>k+'='+v).join('\n')+'\n',{mode:0o600,flag:'wx'});
  }
  const sql=neon(runtime.DATABASE_URL,{fetchOptions:{signal:AbortSignal.timeout(15000)}});
  const [privileges]=await sql.query("select current_user as role,has_table_privilege(current_user,'public.heisenberg_state','SELECT') as direct_read,pg_has_role(current_user,'neon_superuser','MEMBER') as admin,pg_has_role(current_user,'service_role','MEMBER') as broad_role");
  if(privileges.direct_read||privileges.admin||privileges.broad_role||privileges.role!=='heisenberg_runtime')throw Error('Runtime privileges too broad');
  const [result]=await sql.query('select public.hb_lookup_credential($1) as result',['0'.repeat(64)]);
  if(result.result!==null)throw Error('Invalid synthetic lookup');
  console.log('Runtime connection verified: existing RPCs accessible; direct workspace reads and administrative role membership denied.');
 }finally{await admin.end();}
}
main().catch(error=>{console.error(JSON.stringify({error:'Runtime setup failed; private details suppressed',code:/^[A-Z0-9]{5}$/.test(error.code||'')?error.code:'runtime_validation'}));process.exitCode=1;});
