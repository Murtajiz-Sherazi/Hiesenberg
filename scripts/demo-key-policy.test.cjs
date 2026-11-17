const {test}=require('node:test');const assert=require('node:assert/strict');const {createLoader}=require('./test-loader.cjs');
const load=createLoader({env:{HEISENBERG_LOOKUP_SECRET:'synthetic-demo-policy-pepper-at-least-32-characters',HEISENBERG_KEY_SALT:'synthetic-admin-salt',HEISENBERG_KEY_HASH:'0'.repeat(128)}});
test('demo keys accept memorable twelve-character keys without mandatory character classes',()=>{
 const {assertStrongKey}=load('src/lib/accounts/goldenKeys.ts');
 for(const key of ['#842907531/6','orbitcloud42']){assert.doesNotThrow(()=>assertStrongKey(key,'DEMO'));assert.throws(()=>assertStrongKey(key,'USER'));}
 for(const key of ['#84290753/6','aaaaaaaaaaaa','abcabcabcabc','password123456']){assert.throws(()=>assertStrongKey(key,'DEMO'));assert.doesNotThrow(()=>assertStrongKey(key,'DEMO',true));assert.throws(()=>assertStrongKey(key,'USER',true));}
 for(const key of ['', '   ', 'x'.repeat(129)])assert.throws(()=>assertStrongKey(key,'DEMO',true));
});

test('demo creation defaults permissions and budgets and accepts explicitly acknowledged weak passwords',async()=>{
 const {administrativePayload}=load('src/lib/accounts/administration.ts');
 const body={display_name:'Shared sample',account_type:'DEMO',chosenKey:'orbit7',acceptWeakKey:true};
 const result=await administrativePayload('create',body);
 assert.equal(result.usage_limits.chat,0);assert.equal(result.usage_limits.research,0);
 assert.equal(result.permissions.includes('goals.write'),false);assert.ok(result.seed);
 await assert.rejects(administrativePayload('create',{...body,acceptWeakKey:false}));
});
test('demo create and rotation use the relaxed policy, while a client cannot downgrade USER rotation',async()=>{
 const {administrativePayload}=load('src/lib/accounts/administration.ts'),{matchesCredential}=load('src/lib/accounts/goldenKeys.ts');
 const base={display_name:'Synthetic demo',account_type:'DEMO',notes:'',permissions:[],chosenKey:'orbitcloud42',usage_limits:{chat:0,research:0,storage_bytes:500000,jobs:0,estimated_tokens:0}};
 const created=await administrativePayload('create',base);assert.equal(created.account_type,'DEMO');assert.equal(await matchesCredential(base.chosenKey,created.credential),true);
 const rotated=await administrativePayload('rotate',base,'DEMO');assert.equal(await matchesCredential(base.chosenKey,rotated.credential),true);
 await assert.rejects(administrativePayload('rotate',base,'USER'));
 await assert.rejects(administrativePayload('create',{...base,account_type:'USER'}));
});
