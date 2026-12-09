const {test}=require('node:test'),assert=require('node:assert/strict'),zlib=require('node:zlib');
const {PGlite}=require('@electric-sql/pglite');
const {parseArchive,restoreApplication}=require('./postgres-transfer.cjs');
test('PostgreSQL transfer restores escaped data transactionally with foreign keys enabled and refuses overwrites',async()=>{
 const data={goals:[{id:'g',name:'Text with\ttab, newline\nand \\slash'}],unknown:{preserve:true}};
 const encode=value=>String(value).replaceAll('\\','\\\\').replaceAll('\t','\\t').replaceAll('\n','\\n');
 const text='-- Downloaded SQL is ignored\nDROP DATABASE malicious;\nCOPY public.hb_accounts (id, display_name, account_type) FROM stdin;\nowner\tOwner\tADMIN\n\\.\nCOPY public.heisenberg_state (account_id, revision, data) FROM stdin;\nowner\t7\t'+encode(JSON.stringify(data))+'\n\\.\n';
 const tables=parseArchive(zlib.gzipSync(text)),db=new PGlite();
 try{
  const result=await restoreApplication(db,tables);assert.equal(result.workspaceContentsVerified,true);
  const row=(await db.query("select revision,data from heisenberg_state where account_id='owner'")).rows[0];assert.equal(row.revision,7);assert.deepEqual(row.data,data);
  assert.equal((await db.query("select count(*)::int as n from pg_constraint where conname='hb_state_account_fk'")).rows[0].n,1);
  await assert.rejects(restoreApplication(db,tables),/Refusing overwrite/);
 }finally{await db.close();}
 const broken=new PGlite();try{tables.find(t=>t.name==='heisenberg_state').rows[0][0]='missing-parent';await assert.rejects(restoreApplication(broken,tables));assert.equal((await broken.query("select to_regclass('public.heisenberg_state') as t")).rows[0].t,null);}finally{await broken.close();}
});
