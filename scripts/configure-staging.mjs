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
const serviceKey=await hidden('Paste Heisenberg Staging service_role key (hidden): ');
if(!/^[A-Za-z0-9_.-]{30,}$/.test(serviceKey)) throw new Error('Invalid key format.');
const key=await hidden('Choose a NEW staging-only Golden Key, 20+ varied characters (hidden): ');
if(key.length<20||key.length>128||key.trim()!==key||!/[A-Z]/.test(key)||!/[a-z]/.test(key)||!/[0-9]/.test(key)||!/[\W_]/.test(key)||new Set(key).size<10) throw new Error('Use a strong varied staging key.');
if(await hidden('Confirm staging Golden Key (hidden): ')!==key) throw new Error('Keys do not match.');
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
