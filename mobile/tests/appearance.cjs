// Run after node mobile/bundle.cjs. FINCH_WEB can point to a local HTTP preview.
const {chromium}=require('playwright-core');
const {pathToFileURL}=require('node:url');
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const mobile=pathToFileURL(process.env.FINCH_DOCUMENT||path.resolve(__dirname,'../build/www/finch.html')).href;
const web=process.env.FINCH_WEB||pathToFileURL(path.resolve(__dirname,'../../index.html')).href;
const out=path.resolve(__dirname,'../build/appearance');
fs.mkdirSync(out,{recursive:true});

async function check(browser,platform,width,height){
 const native=platform!=='web',phone=width<=850;
 const context=await browser.newContext({viewport:{width,height},colorScheme:'dark',hasTouch:phone,
   isMobile:phone,offline:native,reducedMotion:'reduce',serviceWorkers:'block'});
 const page=await context.newPage(),errors=[];
 page.setDefaultTimeout(4000);
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',e=>{if(native&&/^https?:|^wss?:/.test(e.url()))errors.push(e.url())});
 if(native)await page.addInitScript(platform=>{
    const read=()=>sessionStorage.profile||'';
    const save=text=>{sessionStorage.profile=text;return true};
    if(platform==='android'){
      window.osDark=true;
      window.FinchAndroid={read,save,systemDark:()=>window.osDark,appearance:v=>window.preference=v,feedback(){}};
    }else{
      window.finchInitial=btoa(unescape(encodeURIComponent(read())));
      window.webkit={messageHandlers:{progress:{postMessage:async text=>save(text)},
       appearance:{postMessage:v=>window.preference=v},feedback:{postMessage(){}}}};
    }
 },platform);
 const os=async dark=>{
   if(platform==='android')await page.evaluate(v=>{window.osDark=v;window.dispatchEvent(new Event('finchappearance'))},dark);
   else await page.emulateMedia({colorScheme:dark?'dark':'light'});
 };
 const verify=async(theme,pref)=>{
   await page.locator('html[data-theme="'+theme+'"]').waitFor();
   assert.equal(await page.locator('#theme-toggle').getAttribute('aria-pressed'),String(theme==='dark'));
   assert.equal(await page.locator('.appearance .active').first().getAttribute('data-value'),pref);
   if(native)assert.equal(await page.evaluate(()=>window.preference),pref);
   assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).colorScheme),theme);
   assert.deepEqual(errors,[]);
 };
 const click=async(a,v,scope='')=>{
   const control=page.locator(scope+'[data-act="'+a+'"]'+(v?'[data-value="'+v+'"]':'')+':visible').first();
   await control.evaluate(b=>b.scrollIntoView({block:'center',behavior:'instant'}));
   if(phone)await control.tap();else await control.click();
 };
 const shot=async name=>{
   await page.evaluate(async()=>{await document.fonts.ready;scrollTo(0,0)});
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
   await page.screenshot({path:path.join(out,platform+'-'+width+'-'+name+'.png')});
 };
 try{
   await page.goto(native?mobile:web);await page.locator('#question').waitFor();
   await verify('dark','system');await shot('practice');
   await os(false);await verify('light','system');await shot('light');
   await click('pick','1');
   const selected=await page.locator('.answer.selected').innerText();
   await click('toggleTheme');await verify('dark','dark');
   await os(true);await os(false);await verify('dark','dark');
   await shot('selected');
   await page.reload();await page.locator('#question').waitFor();
   await verify('dark','dark');assert.equal(await page.locator('.answer.selected').innerText(),selected);
   if(phone)await click('settings',null,'.quick ');
   await click('theme','light');await verify('light','light');
   await os(true);await verify('light','light');
   await click('theme','system');await verify('dark','system');
   if(phone){await shot('settings');await click('close',null,'dialog ')}
   await page.locator('.answer').filter({hasText:'It increases'}).click();
   await click('advance');
   await page.locator('.feedback').waitFor();
   await page.locator('.feedback').scrollIntoViewIfNeeded();
   await page.screenshot({path:path.join(out,platform+'-'+width+'-wrong.png')});
   await click('toggleTheme');await verify('light','light');
   await click('toggleTheme');await verify('dark','dark');
   assert.match(await page.locator('.feedback').innerText(),/Not quite/);
   await click('nav','review');await click('reviewAll');
   await page.locator('.answer').filter({hasText:'It decreases'}).click();
   await click('advance');await click('explain');await click('guess');
   await shot('explanation');await click('close',null,'dialog ');
   await click('nav','tests');await shot('test');
   if(native){
     await page.evaluate(()=>{
       const q=bank.find(q=>q.family==='cfp:tax-equivalent-yield');
       run('nav','practice');run('program','CFP');
       current().practice.all=makeRound([q.id],'Practice','all');render(true);
     });
     await click('calculator');await page.locator('[data-key="5"]').tap();
     assert.equal(await page.locator('#calc-value').innerText(),'5');
     await shot('calculator');await click('close',null,'dialog ');
   }
   await os(false);await verify('dark','dark');
   await click('stats');await shot('progress');await click('reset');await click('confirmReset');
   await page.locator('dialog').waitFor({state:'hidden'});await verify('light','system');
   assert.deepEqual(errors,[]);console.log('Appearance passed',platform,width);
 }catch(e){console.error(platform,width,errors,e.message);throw e}
 finally{await context.close()}
}
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME,headless:true,args:['--disable-background-networking','--disable-sync']});
 try{
  const runs=await Promise.allSettled([['web',1366,960],['web',375,812],['android',320,568],['apple',390,844],['android',820,1180]].map(a=>check(b,...a)));
  if(runs.some(r=>r.status==='rejected'))process.exitCode=1;
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
