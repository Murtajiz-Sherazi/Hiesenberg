const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const {randomUUID}=require('node:crypto');const {PGlite}=require('@electric-sql/pglite');
test('real queue coalesces bursts, preempts background work, invalidates stale inference, mirrors once and stops safely',async()=>{
 const db=new PGlite();try{
 await db.exec('create role anon;create role authenticated;create role service_role;');await db.exec(fs.readFileSync('supabase/schema.sql','utf8'));
 const thread=randomUUID(),state={settings:[{id:'chat',key:'private.chat.'+thread,value:JSON.stringify({id:thread,title:'Synthetic',messages:[]})}],preserve:'existing'};
 await db.query("update heisenberg_state set data=$1,revision=9 where account_id='owner'",[state]);
 for(const file of ['20261020_accounts.sql','20261023203523_account_session_expiry.sql','20261106221011_omnipresence_transport.sql','20261109105522_professor_accountability.sql','20261117133510_seamless_conversation.sql']){const s=fs.readFileSync('supabase/migrations/'+file,'utf8');await db.exec(s);await db.exec(s);}
 const sql=async(name,args)=>{const entries=Object.entries(args);return(await db.query(`select public.${name}(${entries.map(([k],i)=>k+' => $'+(i+1)).join(',')}) as result`,entries.map(([,v])=>v))).rows[0].result;};
 const proof={p_session:randomUUID(),p_digest:'a'.repeat(64)},worker='c'.repeat(64);
 await sql('hb_login',{p_credential:null,p_legacy:true,p_expected_version:null,...proof});await sql('hb_telegram_prepare',{...proof,p_code_digest:'b'.repeat(64),p_thread:thread});
 const receive=(id,text,link=null)=>sql('hb_telegram_receive',{p_update:id,p_user:123,p_chat:123,p_text:text,p_link_digest:link});
 await receive(1,'/start HB_code','b'.repeat(64));await sql('hb_omni_configure',{p_digest:worker});
 await sql('hb_omni_tick',{p_worker:worker});
 const background=await sql('hb_omni_claim',{p_worker:worker,p_lease:'d'.repeat(64)});assert.equal(background.job.kind,'sync');
 await receive(2,'I want a portfolio');await receive(3,'A website, for clients');await receive(4,'Use three existing projects');
 assert.equal((await db.query("select count(*)::int as n from hb_omni_jobs where kind='inbound'")).rows[0].n,1);
 assert.equal(await sql('hb_cloud_account',{p_session:background.job.id,p_digest:'d'.repeat(64)}),null,'incoming conversation revokes background write authority');
 assert.equal(await sql('hb_omni_claim',{p_worker:worker,p_lease:'e'.repeat(64)}),null,'debounce waits for the burst');
 await db.query("update hb_omni_jobs set next_at=now() where kind='inbound'");
 const first=await sql('hb_omni_claim',{p_worker:worker,p_lease:'e'.repeat(64)});assert.match(first.job.payload.message,/portfolio[\s\S]*clients[\s\S]*three/);
 await receive(5,'Actually use video instead');
 await assert.rejects(sql('hb_cloud_write_state',{p_session:first.job.id,p_digest:'e'.repeat(64),expected_revision:9,new_data:state}),'superseded model cannot save a stale reply or proposal');
 assert.equal(await sql('hb_omni_finish',{p_session:first.job.id,p_digest:'e'.repeat(64),p_success:false}),true,'cancelled job can finish harmlessly');
 await db.query("update hb_omni_jobs set next_at=now() where kind='inbound'");
 const next=await sql('hb_omni_claim',{p_worker:worker,p_lease:'f'.repeat(64)});assert.match(next.job.payload.message,/three[\s\S]*video/);
 const lease={p_session:next.job.id,p_digest:'f'.repeat(64)},through=new Date().toISOString();
 await sql('hb_omni_mirror',{...lease,p_thread:thread,p_messages:[{key:'message:synthetic:reply',parts:['One coherent reply']}],p_through:through,p_metrics:{processingMs:3000}});
 await sql('hb_omni_mirror',{...lease,p_thread:thread,p_messages:[{key:'message:synthetic:reply',parts:['One coherent reply']}],p_through:through});
 assert.equal((await db.query("select count(*)::int as n from hb_omni_outbox where message_key='message:synthetic:reply'")).rows[0].n,1);
 assert.equal(Date.parse((await sql('hb_omni_job_info',lease)).mirrorAfter),Date.parse(through));
 await receive(6,'/stop');assert.equal(await sql('hb_cloud_account',lease),null);
 assert.equal((await db.query("select status from hb_omni_outbox where message_key='message:synthetic:reply'")).rows[0].status,'dead','stop cancels queued stale replies');
 const times=(await db.query("select to_char(now() at time zone 'UTC'-interval '1 minute','HH24:MI') as start,to_char(now() at time zone 'UTC'+interval '1 hour','HH24:MI') as finish,to_char(now() at time zone 'UTC'+interval '3 hours','HH24:MI') as quiet,to_char(now() at time zone 'UTC'+interval '4 hours','HH24:MI') as wake")).rows[0];
 await sql('hb_omni_settings_save',{...proof,p_config:{enabled:true,timezone:'UTC',workStart:times.start,workEnd:times.finish,quietStart:times.quiet,quietEnd:times.wake,daysOff:[],dailyCap:6,intervalMinutes:120}});
 await db.query("insert into hb_omni_outbox(account_id,message_key,part,text,proactive,status,created_at) values('owner','old-uncertain',0,'Uncertain old send',true,'uncertain',now()-interval '8 days')");
 assert.equal(await sql('hb_omni_review_allowed',{p_account:'owner'}),true,'an old uncertain receipt never silences all future follow-ups');
 assert.equal((await db.query("select status from hb_omni_outbox where message_key='old-uncertain'")).rows[0].status,'uncertain','uncertain messages are not replayed');
 await db.query("update hb_omni_outbox set created_at=now() where message_key='old-uncertain'");
 assert.equal(await sql('hb_omni_review_allowed',{p_account:'owner'}),false,'recent uncertainty still enforces a cooldown');
 assert.deepEqual((await db.query("select data from heisenberg_state where account_id='owner'")).rows[0].data,state);
 const exposed=(await db.query("select count(*)::int as n from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('hb_omni_mirror','hb_omni_review_result') and has_function_privilege('anon',p.oid,'EXECUTE')")).rows[0].n;assert.equal(exposed,0);
 }finally{await db.close();}
});
