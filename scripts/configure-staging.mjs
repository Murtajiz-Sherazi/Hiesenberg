// Run privately in your terminal; never pass keys as command-line arguments.
import { randomBytes, scryptSync } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { stdin, stdout } from 'node:process';

if (!stdin.isTTY || !stdin.setRawMode) throw new Error('Run this script in an interactive terminal.');
async function hidden(prompt) {
 stdout.write(prompt);
 stdin.setRawMode(true); stdin.resume(); stdin.setEncoding('utf8');
 return new Promise((resolve, reject) => {
  let value='';
  const finish=()=>{stdin.off('data',read);stdin.setRawMode(false);stdin.pause();stdout.write('\n');};
  function read(chunk) {
   for(const char of chunk) {
    if(char==='\u0003'){finish();reject(new Error('Cancelled'));return;}
    if(char==='\r'||char==='\n'){finish();resolve(value);return;}
    if(char==='\u007f'||char==='\b') value=value.slice(0,-1);
    else if(char>=' ') value+=char;
   }
  }
  stdin.on('data',read);
 });
}
let serviceKey;
while (true) {
 serviceKey=await hidden('Paste Heisenberg Staging service_role key (hidden): ');
 if(/^[A-Za-z0-9_.-]{30,}$/.test(serviceKey)) break;
 console.log('Invalid format. Copy the entire staging service_role key without quotes or surrounding spaces. Try again, or press Ctrl+C to cancel.');
}
let key;
console.log('Choose 20-128 characters with uppercase, lowercase, a number, a symbol, and at least 10 different characters. No surrounding spaces.');
while (true) {
 key=await hidden('Choose a NEW staging-only Golden Key (hidden): ');
 const missing=[];
 if(key.length<20) missing.push('at least 20 characters');
 if(key.length>128) missing.push('no more than 128 characters');
 if(key.trim()!==key) missing.push('no spaces at the beginning or end');
 if(!/[A-Z]/.test(key)) missing.push('an uppercase letter (A-Z)');
 if(!/[a-z]/.test(key)) missing.push('a lowercase letter (a-z)');
 if(!/[0-9]/.test(key)) missing.push('a number (0-9)');
 if(!/[\W_]/.test(key)) missing.push('a symbol, such as ! or #');
 if(new Set(key).size<10) missing.push('at least 10 different characters');
 if(missing.length) {
  console.log('Key needs: '+missing.join('; ')+'. Please try again.');
  continue;
 }
 if(await hidden('Confirm staging Golden Key (hidden): ')===key) break;
 console.log('Keys did not match. Choose and confirm again.');
}
const salt=randomBytes(24).toString('hex');
const values={
 SUPABASE_URL:'https://poufgjucbzovjtonqtxm.supabase.co',
 SUPABASE_SERVICE_ROLE_KEY:serviceKey,
 HEISENBERG_RATE_LIMIT_BACKEND:'postgres',
 HEISENBERG_LOOKUP_SECRET:randomBytes(48).toString('hex'),
 HEISENBERG_KEY_SALT:salt,
 HEISENBERG_KEY_HASH:scryptSync(key,salt,64).toString('hex'),
};
writeFileSync('.env.staging',Object.entries(values).map(([name,value])=>`${name}=${value}`).join('\n')+'\n',{flag:'wx',mode:0o600});
console.log('Created ignored .env.staging. Keep it private. Import only into Preview branch codex/multi-account-golden-keys, never Production. Store your staging key privately; it is not saved.');
