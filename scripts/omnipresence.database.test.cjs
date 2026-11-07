const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {randomUUID}=require('node:crypto');
const {PGlite}=require('@electric-sql/pglite');
test('cloud transport preserves owner data, links once, deduplicates messages and revokes machine leases',async()=>{
 const db=new PGlite();
 try{
  await db.exec('create role anon;create role authenticated;create role service_role;');
  await db.exec(fs.readFileSync('supabase/schema.sql','utf8'));
  const thread=randomUUID(),state={settings:[{id:'chat',key:'private.chat.'+thread,value:JSON.stringify({id:thread,title:'Synthetic',messages:[]})}],unknown:{preserve:true}};
  await db.query("update heisenberg_state set data=$1,revision=9 where account_id='owner'",[state]);
  for(const file of ['20261020_accounts.sql','20261023203523_account_session_expiry.sql','20261106221011_omnipresence_transport.sql']){
   const source=fs.readFileSync('supabase/migrations/'+file,'utf8');await db.exec(source);await db.exec(source);
  }
  assert.deepEqual((await db.query("select data from heisenberg_state where account_id='owner'")).rows[0].data,state);
  const sql=async(name,args)=>{const entries=Object.entries(args);return(await db.query(`select public.${name}(${entries.map(([key],i)=>key+' => $'+(i+1)).join(',')}) as result`,entries.map(([,v])=>v))).rows[0].result;};
  const proof={p_session:randomUUID(),p_digest:'a'.repeat(64)};
  await sql('hb_login',{p_credential:null,p_legacy:true,p_expected_version:null,...proof});
  await assert.rejects(sql('hb_omni_settings_save',{...proof,p_config:{}}));
  await sql('hb_telegram_prepare',{...proof,p_code_digest:'b'.repeat(64),p_thread:thread});
  assert.equal((await sql('hb_telegram_receive',{p_update:1,p_user:123,p_chat:123,p_text:'/start HB_code',p_link_digest:'b'.repeat(64)})).linked,true);
  assert.equal((await sql('hb_telegram_receive',{p_update:2,p_user:999,p_chat:999,p_text:'Unlinked'})).accepted,false);
  assert.equal((await sql('hb_telegram_receive',{p_update:3,p_user:123,p_chat:123,p_text:'Synthetic question'})).accepted,true);
  assert.equal((await sql('hb_telegram_receive',{p_update:3,p_user:123,p_chat:123,p_text:'Synthetic question'})).duplicate,true);
  assert.equal((await db.query('select count(*)::int as count from hb_omni_jobs')).rows[0].count,1);
  await sql('hb_omni_configure',{p_digest:'c'.repeat(64)});
  const job=await sql('hb_omni_claim',{p_worker:'c'.repeat(64),p_lease:'d'.repeat(64)});
  assert.equal(job.account.id,'owner');assert.equal(job.job.attempts,1);
  assert.equal(await sql('hb_omni_claim',{p_worker:'c'.repeat(64),p_lease:'e'.repeat(64)}),null);
  const lease={p_session:job.job.id,p_digest:'d'.repeat(64)};
  await assert.rejects(sql('hb_cloud_read_state',{...lease,p_digest:'e'.repeat(64)}));
  assert.equal((await sql('hb_cloud_read_state',lease)).revision,9);
  assert.equal(await sql('hb_cloud_write_state',{...lease,expected_revision:8,new_data:state}),false);
  const delivery=await sql('hb_omni_delivery_claim',{p_worker:'c'.repeat(64),p_lease:'f'.repeat(64)});
  assert.equal(delivery.chatId,'123');
  assert.equal(await sql('hb_omni_delivery_finish',{p_worker:'c'.repeat(64),p_id:delivery.id,p_lease:'f'.repeat(64),p_outcome:'delivered',p_message_id:44}),true);
  assert.equal(await sql('hb_omni_enqueue',{...lease,p_key:'mirror:one',p_parts:['First part','Second part']}),true);
  assert.equal(await sql('hb_omni_enqueue',{...lease,p_key:'mirror:one',p_parts:['First part','Second part']}),false);
  const first=await sql('hb_omni_delivery_claim',{p_worker:'c'.repeat(64),p_lease:'f'.repeat(64)});
  assert.equal(first.text,'First part');
  await sql('hb_omni_delivery_finish',{p_worker:'c'.repeat(64),p_id:first.id,p_lease:'f'.repeat(64),p_outcome:'uncertain'});
  assert.equal(await sql('hb_omni_delivery_claim',{p_worker:'c'.repeat(64),p_lease:'f'.repeat(64)}),null,'Later parts wait for uncertain earlier delivery');
  assert.equal(await sql('hb_omni_enqueue',{...lease,p_key:'review:off',p_parts:['Proactive'],p_proactive:true}),false);
  await sql('hb_telegram_unlink',proof);
  await assert.rejects(sql('hb_cloud_read_state',lease));
  const info=(await db.query("select (select count(*) from pg_tables where schemaname='public' and not rowsecurity)::int as unprotected,(select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'hb_cloud_%' and has_function_privilege('anon',p.oid,'EXECUTE'))::int as callable")).rows[0];
  assert.equal(info.unprotected,0);assert.equal(info.callable,0);
 }finally{await db.close();}
});
