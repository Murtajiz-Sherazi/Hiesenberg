// Imports the verified recovery archive into a NEW dedicated Neon project only.
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const {Client}=require('@neondatabase/serverless');
const {parseArchive,restoreApplication}=require('./postgres-transfer.cjs');
let phase='configuration';
const parse=file=>Object.fromEntries(fs.readFileSync(file,'utf8').split(/\r?\n/).filter(l=>l&&!l.startsWith('#')&&l.includes('=')).map(l=>{const i=l.indexOf('=');return[l.slice(0,i),l.slice(i+1).replace(/^(["'])(.*)\1$/,'$2')];}));
async function main(){
 const config=parse('.env.neon.admin.local');
 if(config.NEON_PROJECT_ID!=='summer-night-07590199')throw Error('Unexpected migration target');
 const url=new URL(config.DATABASE_URL);
 if(!url.hostname.endsWith('.neon.tech')||url.hostname.includes('-pooler'))throw Error('Direct Neon migration connection required');
 phase='archive';const archive=fs.readFileSync('C:/Users/syeds/Downloads/db_cluster-07-12-2026@17-05-56.backup.gz');
 const status=JSON.parse(fs.readFileSync('E:/hiesenberg data saved/RECOVERY STATUS.json','utf8'));
 if(createHash('sha256').update(archive).digest('hex')!==status.archiveSHA256)throw Error('Archive checksum differs');
 const tables=parseArchive(archive),client=new Client({connectionString:config.DATABASE_URL});
 phase='connect';await client.connect();
 try{
  const db={query:(sql,values)=>client.query(sql,values),exec:sql=>client.query(sql)};
  phase='restore';const result=await restoreApplication(db,tables);
  fs.writeFileSync('artifacts/neon-import-verification.json',JSON.stringify({projectId:config.NEON_PROJECT_ID,archiveSHA256:status.archiveSHA256,verifiedAt:new Date().toISOString(),...result},null,2));
  console.log('Verified Neon import: '+Object.keys(result.tableCounts).length+' application tables; workspace JSON matches the recovered archive.');
 }finally{await client.end();}
}
main().catch(error=>{console.error(JSON.stringify({phase,error:'Neon import failed; private details suppressed. Original backups and Supabase are unchanged.',code:/^[A-Z0-9]{5}$/.test(error.code||'')?error.code:'migration_validation'}));process.exitCode=1;});
