// Private terminal input only. Changes the isolated staging verifier, never Production.
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { stdin, stdout } from 'node:process';

if (!stdin.isTTY || !stdin.setRawMode) throw new Error('Run in your interactive PowerShell terminal.');
const filename = '.env.staging';
const text = readFileSync(filename, 'utf8');
if (!/^SUPABASE_URL=https:\/\/poufgjucbzovjtonqtxm\.supabase\.co\r?$/m.test(text)) {
  throw new Error('The isolated staging configuration could not be verified. Nothing changed.');
}
function value(text, name) {
  return text.split(/\r?\n/).find(line => line.startsWith(name + '='))?.slice(name.length + 1).replace(/^(["'])(.*)\1$/, '$2');
}
let production = '';
try { production = readFileSync('.env.local', 'utf8'); } catch { /* No local production verifier. */ }
const ownerSalt = value(production, 'HEISENBERG_KEY_SALT');
const ownerHash = value(production, 'HEISENBERG_KEY_HASH');
async function hidden(prompt) {
  stdout.write(prompt);
  stdin.setRawMode(true); stdin.resume(); stdin.setEncoding('utf8');
  return new Promise((resolve, reject) => {
    let input = '';
    const finish = () => { stdin.off('data', read); stdin.setRawMode(false); stdin.pause(); stdout.write('\n'); };
    function read(chunk) {
      for (const char of chunk) {
        if (char === '\u0003') { finish(); reject(new Error('Cancelled; nothing changed.')); return; }
        if (char === '\r' || char === '\n') { finish(); resolve(input); return; }
        if (char === '\u007f' || char === '\b') input = input.slice(0, -1);
        else if (char >= ' ' && input.length < 256) input += char;
      }
    }
    stdin.on('data', read);
  });
}
console.log('Create a separate TEST key. Your live Golden Key will not change.');
console.log('Use 20–128 characters: uppercase, lowercase, a number, a symbol, and at least 10 different characters.');
let key;
while (true) {
  key = await hidden('New staging-only Golden Key (hidden): ');
  if (key.length < 20 || key.length > 128 || key.trim() !== key || !/[A-Z]/.test(key) || !/[a-z]/.test(key) || !/[0-9]/.test(key) || !/[\W_]/.test(key) || new Set(key).size < 10) {
    console.log('The key needs all the requirements above. Please try again.'); continue;
  }
  if (ownerSalt && /^[a-f0-9]{128}$/i.test(ownerHash || '') && timingSafeEqual(scryptSync(key, ownerSalt, 64), Buffer.from(ownerHash, 'hex'))) {
    console.log('Choose a different test key from your live Golden Key.'); continue;
  }
  if (await hidden('Confirm staging-only Golden Key (hidden): ') === key) break;
  console.log('The entries did not match. Please try again.');
}
const salt = randomBytes(24).toString('hex');
const hash = scryptSync(key, salt, 64).toString('hex');
let updated = text;
for (const [name, replacement] of [['HEISENBERG_KEY_SALT', salt], ['HEISENBERG_KEY_HASH', hash]]) {
  if (!new RegExp('^' + name + '=', 'm').test(updated)) throw new Error('Staging verifier is missing; nothing changed.');
  updated = updated.replace(new RegExp('^' + name + '=[^\r\n]*', 'm'), name + '=' + replacement);
}
writeFileSync(filename, updated, { mode: 0o600 });
key = '';
console.log('Saved the staging-only verifier. The key itself is not saved. Keep your test key privately.');
console.log('Tell Codex: staging key ready. Codex will upload only this staging verifier and redeploy the preview.');
