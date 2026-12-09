const {chromium,expect}=require('@playwright/test');
const {spawn}=require('node:child_process');
const assert=require('node:assert/strict');
(async()=>{
 const base='http://127.0.0.1:3240';
 const server=spawn(process.execPath,[require.resolve('next/dist/bin/next'),'start','--hostname','127.0.0.1','--port','3240'],{env:{...process.env,SUPABASE_URL:'',SUPABASE_SERVICE_ROLE_KEY:'',NODE_ENV:'production'},stdio:'ignore'});
 let browser;
 try{
  for(let i=0;i<100;i++){try{if((await fetch(base+'/demo')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  assert.equal((await fetch(base+'/demo')).status,200);
  assert.equal((await fetch(base+'/api/admin/accounts')).status,401);
  assert.equal((await fetch(base+'/',{redirect:'manual'})).status,307);
  browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'chrome'}:{})});
  const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[],apiCalls=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/'))apiCalls.push(r.url());});
  await page.goto(base+'/demo');
  await expect(page.getByText('INTERACTIVE SHOWCASE · FICTIONAL DATA · SCRIPTED CONVERSATION')).toBeVisible();
  await page.getByRole('button',{name:'Explore the workspace',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Launch a neighborhood observatory',exact:true})).toBeVisible();
  await page.getByLabel('Explore a fictional goal').selectOption({label:'Build a solar-powered reading room'});
  await expect(page.getByRole('heading',{name:'Build a solar-powered reading room',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Memory',exact:true}).click();await expect(page.getByText('Fictional planning preference')).toBeVisible();
  await page.getByRole('button',{name:'Research',exact:true}).click();await expect(page.getByText('Fictional observatory location study')).toBeVisible();
  await page.getByRole('button',{name:'Talk to Professor ↗',exact:true}).click();
  await expect(page.getByText(/I am Professor Heisenberg, your thinking partner/)).toBeVisible();
  await page.getByRole('button',{name:'How would you help me build a portfolio?',exact:true}).click();
  await expect(page.getByText(/First, I would ask what your portfolio needs to prove/)).toBeVisible();
  await page.getByRole('button',{name:'Close chat',exact:true}).click();
  await page.getByRole('button',{name:'Overview',exact:true}).click();
  await page.screenshot({path:'artifacts/interview-demo-desktop.png',fullPage:true});
  await page.setViewportSize({width:390,height:844});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.screenshot({path:'artifacts/interview-demo-mobile.png',fullPage:true});
  assert.deepEqual(errors,[]);assert.deepEqual(apiCalls,[]);
  console.log('PASS: interview demo works with no database or login; goal navigation, memory, research, scripted chat, desktop/mobile layout; no API requests; private routes stay protected.');
 }finally{if(browser)await browser.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
