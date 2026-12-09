const {test}=require('node:test'),assert=require('node:assert/strict');
const {createLoader}=require('./test-loader.cjs');
const connection='postgresql://runtime:synthetic@ep-synthetic.us-east-1.aws.neon.tech/heisenberg?sslmode=require';
function fixture(env={},query=async()=>[{result:true}]){
 let calls=0,last;
 const load=createLoader({env:{HEISENBERG_DATABASE_BACKEND:'neon',DATABASE_URL:connection,...env},overrides:{'@neondatabase/serverless':{neon:()=>({query:async(sql,args)=>{calls++;last={sql,args};return query(sql,args);}})}}});
 return{...load('src/lib/accounts/database.ts'),calls:()=>calls,last:()=>last};
}
test('Neon adapter parameterizes values and preserves null/false results',async()=>{
 const f=fixture({},async()=>[{result:false}]),content="x'); drop table hb_accounts; --";
 assert.equal(await f.accountRPC('hb_write_state',{expected_revision:4,new_data:{message:content}}),false);
 assert.equal(f.last().sql,'select public."hb_write_state"("expected_revision" => $1,"new_data" => $2) as result');
 assert.equal(f.last().args[1].message,content);assert.equal(f.last().sql.includes(content),false);
 assert.equal(await fixture({},async()=>[{result:null}]).accountRPC('hb_session',{}),null);
 for(const name of ['hb_session;select 1','public.hb_session','hb_session()'])await assert.rejects(f.accountRPC(name,{}));
 await assert.rejects(f.accountRPC('hb_session',{'p_session);select 1':1}));
 assert.equal(f.calls(),1);
});
test('Neon keeps JSON message arrays distinct from native PostgreSQL rate-limit arrays',async()=>{
 const f=fixture();
 await f.accountRPC('hb_omni_mirror',{p_messages:[{key:'m',parts:['hello']}],p_parts:['hello'],p_keys:['bucket'],p_limits:[10]});
 assert.equal(typeof f.last().args[0],'string');assert.deepEqual(JSON.parse(f.last().args[0]),[{key:'m',parts:['hello']}]);
 assert.deepEqual(JSON.parse(f.last().args[1]),['hello']);assert.deepEqual(Array.from(f.last().args[2]),['bucket']);assert.deepEqual(Array.from(f.last().args[3]),[10]);
});
test('Neon fails closed on configuration and redacts provider errors without replaying writes',async()=>{
 for(const env of [{DATABASE_URL:''},{DATABASE_URL:'https://example.com'},{DATABASE_URL:connection.replace('.neon.tech','.example.com')},{DATABASE_URL:connection.replace('require','disable')},{HEISENBERG_DATABASE_BACKEND:'unknown'}]){
  const f=fixture(env);await assert.rejects(f.accountRPC('hb_session',{}));assert.equal(f.calls(),0);
 }
 const f=fixture({},async()=>{const e=Error('PRIVATE connection and SQL details');e.code='23505';throw e;});
 await assert.rejects(f.accountRPC('hb_admin_execute',{}),e=>e.code==='23505'&&!e.message.includes('PRIVATE'));
 assert.equal(f.calls(),1);
});
