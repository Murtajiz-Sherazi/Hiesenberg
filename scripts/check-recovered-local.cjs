const fs=require('node:fs');
async function main(){
 const body=fs.readFileSync('.env.omnipresence.production','utf8');
 const line=body.split(/\r?\n/).find(l=>l.startsWith('HEISENBERG_WORKER_SECRET='));
 const key=line.slice(line.indexOf('=')+1).replace(/^(["'])(.*)\1$/,'$2');
 for(const url of ['http://127.0.0.1:3350/login','http://127.0.0.1:3351/health'])if(!(await fetch(url)).ok)throw Error('Local app unavailable');
 if((await fetch('http://127.0.0.1:3350/api/dashboard')).status!==401)throw Error('Private dashboard is not protected');
 const r=await fetch('https://heisenberg-omnipresence.murtajizali5477.workers.dev/inference',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({system:'Reply READY only.',input:'Recovered local app connectivity check',mode:'fast'}),signal:AbortSignal.timeout(30000)});
 const data=await r.json();if(!r.ok||typeof data.text!=='string'||!data.text.trim())throw Error('AI gateway unavailable');
 console.log('PASS: recovered app, local database and free AI gateway respond; private dashboard protected. No personal records sent in the AI connectivity check.');
}
main().catch(()=>{console.error('Recovered app connectivity check failed; private details suppressed.');process.exitCode=1;});
