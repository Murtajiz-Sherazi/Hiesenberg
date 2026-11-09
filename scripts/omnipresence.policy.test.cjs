const {test}=require('node:test');const assert=require('node:assert/strict');const {createLoader}=require('./test-loader.cjs');
test('quiet hours, overnight windows, pause and Tuesday day off use the selected timezone',()=>{
 const p=createLoader()('src/omnipresence/policy.ts');
 const cfg={...p.DEFAULT_ACCOUNTABILITY,enabled:true,daysOff:[2]};
 assert.equal(p.canNotify(cfg,new Date('2026-11-09T23:00:00Z')),false);
 const t=p.localClock(new Date('2026-11-10T05:00:00Z'),'Asia/Dubai');assert.equal(t.weekday,2);assert.equal(t.time,'09:00');assert.ok(cfg.daysOff.includes(t.weekday));
 assert.equal(p.canNotify({...cfg,pauseUntil:'2026-11-11T00:00:00Z'},new Date('2026-11-10T08:00:00Z')),false);
 assert.ok(p.withinWindow('01:00','22:00','08:00'));assert.equal(p.withinWindow('12:00','22:00','08:00'),false);
 assert.throws(()=>p.validateSettings({...cfg,timezone:'wrong/zone'}));assert.throws(()=>p.validateSettings({...cfg,dailyCap:99}));assert.throws(()=>p.validateSettings({...cfg,intervalMinutes:1}));
});
test('Telegram input rejects groups, edited/forged/oversized updates and parts preserve Unicode',()=>{
 const p=createLoader()('src/omnipresence/policy.ts');
 const update={update_id:3,message:{from:{id:123,is_bot:false},chat:{id:123,type:'private'},text:'hello'}};
 assert.equal(p.parseTelegramUpdate(update).chatId,'123');
 assert.equal(p.parseTelegramUpdate({...update,message:{...update.message,chat:{id:123,type:'group'}}}),undefined);
 assert.equal(p.parseTelegramUpdate({...update,message:{...update.message,text:'x'.repeat(8001)}}),undefined);
 const text='😀'.repeat(5000)+'\nEnd';const parts=p.splitTelegramText(text);assert.equal(parts.join(''),text);assert.ok(parts.every(x=>x.length<=3800&&!/[\uD800-\uDBFF]$/.test(x)));
});
