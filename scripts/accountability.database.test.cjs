const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {randomUUID}=require('node:crypto');
const {PGlite}=require('@electric-sql/pglite');

test('scheduled questions append history and enqueue atomically, reject stale drafts and stop on replies, pause or ambiguous delivery',async()=>{
 const db=new PGlite();
 try {
  await db.exec('create role anon;create role authenticated;create role service_role;');
  await db.exec(fs.readFileSync('supabase/schema.sql','utf8'));
  const thread=randomUUID(),state={settings:[{id:'chat',key:'private.chat.'+thread,value:JSON.stringify({id:thread,title:'Synthetic',messages:[]})}],unknown:{preserve:true}};
  await db.query("update heisenberg_state set data=$1,revision=9 where account_id='owner'",[state]);
  for(const file of ['20261020_accounts.sql','20261023203523_account_session_expiry.sql','20261106221011_omnipresence_transport.sql','20261109105522_professor_accountability.sql']) {
   const source=fs.readFileSync('supabase/migrations/'+file,'utf8');await db.exec(source);await db.exec(source);
  }
  assert.deepEqual((await db.query("select data from heisenberg_state where account_id='owner'")).rows[0].data,state);
  const sql=async(name,args)=>{const entries=Object.entries(args);return(await db.query(`select public.${name}(${entries.map(([k],i)=>k+' => $'+(i+1)).join(',')}) as result`,entries.map(([,v])=>v))).rows[0].result;};
  const proof={p_session:randomUUID(),p_digest:'a'.repeat(64)},worker='c'.repeat(64);
  await sql('hb_login',{p_credential:null,p_legacy:true,p_expected_version:null,...proof});
  await sql('hb_telegram_prepare',{...proof,p_code_digest:'b'.repeat(64),p_thread:thread});
  await sql('hb_telegram_receive',{p_update:1,p_user:123,p_chat:123,p_text:'/start HB_code',p_link_digest:'b'.repeat(64)});
  await sql('hb_telegram_receive',{p_update:2,p_user:123,p_chat:123,p_text:'Synthetic'});
  await sql('hb_omni_configure',{p_digest:worker});
  const job=await sql('hb_omni_claim',{p_worker:worker,p_lease:'d'.repeat(64)}),lease={p_session:job.job.id,p_digest:'d'.repeat(64)};
  const times=(await db.query("select to_char(now() at time zone 'UTC'-interval '1 minute','HH24:MI') as start,to_char(now() at time zone 'UTC'+interval '1 hour','HH24:MI') as finish,to_char(now() at time zone 'UTC'+interval '3 hours','HH24:MI') as quiet,to_char(now() at time zone 'UTC'+interval '4 hours','HH24:MI') as wake")).rows[0];
  const cfg={enabled:true,timezone:'UTC',intensity:'balanced',daysOff:[],workStart:times.start,workEnd:times.finish,quietStart:times.quiet,quietEnd:times.wake,dailyCap:6,intervalMinutes:120,priorityGoals:[]};
  assert.equal(await sql('hb_omni_review_reserve',lease),false,'off by default');
  await sql('hb_omni_settings_save',{...proof,p_config:cfg});
  assert.equal(await sql('hb_omni_review_reserve',lease),true);
  assert.equal(await sql('hb_omni_review_reserve',lease),false,'no-op reviews have durable cooldown');
  const message={id:'review:'+job.job.id,role:'assistant',content:'Did you reach the supplier?',status:'sent',createdAt:new Date().toISOString(),proactive:{topic:'supplier',urgency:'normal'}};
  const commit={...lease,p_thread:thread,p_revision:9,p_message:message};
  assert.equal(await sql('hb_omni_review_commit',{...commit,p_revision:8}),false,'intervening changes invalidate generation');
  assert.equal(await sql('hb_omni_review_commit',commit),true);
  assert.equal(await sql('hb_omni_review_commit',commit),false,'no duplicate history or outbound message');
  let saved=await sql('hb_cloud_read_state',lease);
  assert.equal(saved.revision,10);assert.deepEqual(saved.data.unknown,{preserve:true});
  assert.equal(JSON.parse(saved.data.settings[0].value).messages.length,1);
  assert.equal((await db.query('select count(*)::int as n from hb_omni_outbox where proactive')).rows[0].n,1);
  assert.equal((await sql('hb_omni_job_info',lease)).proactiveReceipts[message.id],'queued');
  // A new web reply invalidates a queued question rather than sending an obsolete nudge.
  const conversation=JSON.parse(saved.data.settings[0].value);conversation.messages.push({id:'answer',role:'user',content:'Yes, done',status:'sent',createdAt:new Date().toISOString()});saved.data.settings[0].value=JSON.stringify(conversation);
  await sql('hb_cloud_write_state',{...lease,expected_revision:10,new_data:saved.data});
  assert.equal((await db.query('select status from hb_omni_outbox where proactive')).rows[0].status,'dead');
  assert.equal((await sql('hb_omni_job_info',lease)).proactiveReceipts[message.id],'dead');
  await db.query("update hb_omni_outbox set status='uncertain',created_at=now()-interval '5 hours' where proactive");
  assert.equal(await sql('hb_omni_review_allowed',{p_account:'owner'}),false,'unknown delivery is never escalated');
  await db.query("update hb_omni_outbox set status='delivered' where proactive");
  assert.equal(await sql('hb_omni_review_allowed',{p_account:'owner'}),true);
  await sql('hb_omni_settings_save',{...proof,p_config:{...cfg,enabled:false}});
  assert.equal(await sql('hb_omni_review_commit',{...commit,p_revision:11}),false,'disable rechecked at commit');
  await assert.rejects(sql('hb_omni_review_commit',{...commit,p_digest:'e'.repeat(64)}));
  const permissions=(await db.query("select count(*)::int as n from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'hb_omni_review_%' and has_function_privilege('anon',p.oid,'EXECUTE')")).rows[0];
  assert.equal(permissions.n,0);
 } finally {await db.close();}
});
