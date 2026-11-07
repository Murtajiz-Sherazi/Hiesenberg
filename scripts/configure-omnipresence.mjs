// Run privately in an interactive terminal. Never pass a bot token as an argument.
import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { stdin, stdout } from 'node:process';
if (!stdin.isTTY || !stdin.setRawMode) throw new Error('Run in your private PowerShell terminal.');
async function hidden(prompt) {
 stdout.write(prompt);stdin.setRawMode(true);stdin.resume();stdin.setEncoding('utf8');
 return new Promise((resolve,reject)=>{
  let value='';const finish=()=>{stdin.off('data',read);stdin.setRawMode(false);stdin.pause();stdout.write('\n');};
  function read(chunk){for(const c of chunk){if(c==='\u0003'){finish();reject(Error('Cancelled'));return;}if(c==='\r'||c==='\n'){finish();resolve(value);return;}if(c==='\u007f'||c==='\b')value=value.slice(0,-1);else if(c>=' '&&value.length<256)value+=c;}}
  stdin.on('data',read);
 });
}
async function main(){
 console.log('First revoke the token posted in chat through @BotFather and obtain its replacement.');
 const token=await hidden('Replacement token for @HEISENBERG77_BOT (hidden): ');
 if(!/^\d{6,15}:[A-Za-z0-9_-]{30,60}$/.test(token))throw Error('Invalid token format. Nothing saved.');
 const call=async method=>{
  const r=await fetch(`https://api.telegram.org/bot${token}/${method}`,{signal:AbortSignal.timeout(15000)});
  const d=await r.json();if(!r.ok||!d.ok)throw Error('Telegram verification failed. Check the replacement token; nothing saved.');return d.result;
 };
 const bot=await call('getMe');
 const username=String(bot.username || '');
 if(!/^[A-Za-z0-9_]{5,32}$/.test(username))throw Error('Unexpected bot response. Nothing saved.');
 console.log('Telegram identifies this bot as @'+username+'.');
 // Token rotation preserves the bot ID; usernames may be misspelled or changed.
 if(bot.id!==9211976996)throw Error('Unexpected bot identity. Copy the replacement token for your dedicated Professor bot from BotFather. Nothing saved.');
 const webhook=await call('getWebhookInfo');
 if(webhook.url)throw Error('This bot already has a webhook. It was left unchanged; tell Codex before proceeding.');
 const updates=await call('getUpdates');
 const chats=new Map();
 for(const update of updates){const m=update.message;if(m?.chat?.type==='private'&&!m.from?.is_bot&&m.from?.id===m.chat.id)chats.set(String(m.chat.id),String(m.from.id));}
 if(chats.size!==1)throw Error('Open this bot in your private Telegram chat and press Start. Then rerun this command. Nothing saved.');
 const [chatId,userId]=[...chats][0];
 const values={TELEGRAM_BOT_TOKEN:token,TELEGRAM_BOT_USERNAME:username,TELEGRAM_WEBHOOK_SECRET:randomBytes(32).toString('hex'),HEISENBERG_WORKER_SECRET:randomBytes(48).toString('hex'),TELEGRAM_SETUP_USER_ID:userId,TELEGRAM_SETUP_CHAT_ID:chatId,HEISENBERG_AUTONOMY_ENABLED:'false',HEISENBERG_FREE_ONLY:'true'};
 writeFileSync('.env.omnipresence.staging',Object.entries(values).map(([k,v])=>`${k}=${v}`).join('\n')+'\n',{flag:'wx',mode:0o600});
 console.log('Verified the bot and one private Start chat. Saved ignored staging configuration; no webhook or messages changed.');
 console.log('Application linking still requires your authenticated Heisenberg account. Tell Codex: bot setup ready.');
}
main().catch(error=>{console.error(error instanceof Error&&/^(Invalid|Unexpected|Telegram verification|This bot|Open this bot|Run in|Cancelled)/.test(error.message)?error.message:'Setup could not complete; no credential details displayed.');process.exitCode=1;});
