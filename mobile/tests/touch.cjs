// Run after bundle.cjs. The store injected here is a test double. Platform
// file persistence is exercised by DeviceTest and WebKitSmoke separately.
const {chromium}=require('playwright-core');
const {pathToFileURL}=require('node:url');
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const url=pathToFileURL(path.join(__dirname,'../build/www/finch.html')).href;
const out=path.resolve(__dirname,'../build/checks');
fs.mkdirSync(out,{recursive:true});
async function check(browser,width,height,scale,kind){
 const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:scale,
    offline:true,isMobile:true,hasTouch:true,serviceWorkers:'block',reducedMotion:'reduce',timezoneId:'Asia/Dubai'});
 const errors=[];
 const phone=width<=850;
 const page=await context.newPage();
 if(width===320)await page.clock.setFixedTime(new Date('2026-12-17T23:59:00+04:00'));
 page.setDefaultTimeout(4000);
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,180))});
 page.on('request',e=>{if(/^(?:https?|wss?):/.test(e.url()))errors.push(e.url())});
 await page.addInitScript(platform=>{
    const key='__test_device_storage';
    const read=()=>sessionStorage.getItem(key)||'';
    const save=text=>{if(window.simulateFull)return false;sessionStorage.setItem(key,text);return true};
    if(platform==='android')window.FinchAndroid={read,save,feedback(){}};
    else {
      window.finchInitial=btoa(unescape(encodeURIComponent(read())));
      window.webkit={messageHandlers:{progress:{postMessage:async data=>save(data)},feedback:{postMessage(){}}}};
    }
 },kind);
 const act=(a,v)=>`[data-act="${a}"]${v===undefined?'':'[data-value="'+v+'"]'}`;
 const tap=async(a,v,prefix='')=>{
    if(await page.locator('dialog[open]').count())prefix='dialog[open] ';
    const button=page.locator(prefix+act(a,v)+':visible').first();
    await button.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));
    await button.tap();
 };
 const screenshot=async name=>{
    await page.evaluate(async()=>{await document.fonts.ready;window.scrollTo(0,0)});
    await page.screenshot({path:out+'/'+width+'-'+name+'.png',animations:'disabled'});
 };
 const validate=async(label)=>{
   const result=await page.evaluate(()=>({width:document.documentElement.scrollWidth,view:window.innerWidth,
      links:document.links.length,storage:localStorage.length,length:bank.length}));
   assert.ok(result.width<=width+1&&result.view===width,JSON.stringify({width,label,result}));
   assert.equal(result.length,7236);
   assert.equal(result.links,0);
   assert.equal(result.storage,0);
   assert.deepEqual(errors,[]);
 };
 const choose=async yes=>{
    const index=await page.evaluate(yes=>here(session()).order.indexOf(yes?0:1),yes);
    await tap('pick',String(index));await tap('advance');
 };
 try{
   await page.goto(url);await page.locator('#question').waitFor();
   await validate('launch');await screenshot('practice');
   await tap('bookmark');await choose(true);
   await tap('explain');await tap('flip');
   await tap('guess');await validate('correct');await screenshot('explanation');await tap('close');
   await page.reload();
   assert.deepEqual(await page.evaluate(()=>[xp(),current().guessed.length,current().saved.length,here(session()).graded]),[10,1,1,true]);
   await tap('nav','review');await tap('reviewType','guessed');await tap('reviewAll');
   await choose(false);await validate('mistake');await tap('advance');await tap('again');
   await tap('reviewType','guessed');await validate('review');
   await tap('nav','practice');
   if(phone){await tap('settings',undefined,'.quick ');await tap('level','3','#modal ')}
   else await tap('level','3','aside ');
   await validate('pathways');await screenshot('pathways');await tap('pathway','private');
   if(phone)await tap('settings',undefined,'.quick ');
   await tap('guide');await validate('guide');await tap('close');
   await tap('nav','tests');
   for(const exam of ['FRM','CAIA','CFP','CFA']){
     await tap('program',exam);
     await validate(exam);
     if(exam==='FRM')await screenshot('test');
   }
   await tap('size','10');await tap('start');
   for(let i=0;i<10;i++){
      if(i===3)await page.reload();
      await choose(i%3!==1);await tap('advance');
   }
   await validate('results');await tap('explain');await tap('explain','1');await tap('close');
   assert.deepEqual(await page.evaluate(()=>[study().history[0].score,today(),xp()]),[7,12,80]);
   await tap('retry');await validate('retry');
   await tap('nav','practice');await tap('program','CFP');
   await page.evaluate(()=>{
     const q=bank.find(q=>q.family==='cfp:tax-equivalent-yield');
     current().practice.all=makeRound([q.id],'Practice','all');render(true);
   });
   await tap('calculator');
   for(const k of ['1','0','0','×','5','%','='])await page.locator('[data-key="'+k+'"]').tap();
   assert.equal(await page.locator('#calc-value').textContent(),'5');
   for(const k of ['AC','1','÷','0','='])await page.locator('[data-key="'+k+'"]').tap();
   assert.equal(await page.locator('#calc-value').textContent(),'Error');
   for(const [keys,expected] of [
      ['9√2','2'],['9√+2=','5'],['2+9√=','5'],['8×±2=','-16'],
      ['1÷10000000=±.','0.'],['2+3=±7','7'],['1÷0=6','6']
   ]){
      for(const k of ['AC',...keys])await page.locator('[data-key="'+k+'"]').tap();
      assert.equal(await page.locator('#calc-value').textContent(),expected,keys);
   }
   for(const k of ['AC','2','.','9','÷','0','.','9','='])await page.locator('[data-key="'+k+'"]').tap();
   assert.equal(await page.locator('#calc-value').textContent(),'3.22222222222');
   await screenshot('calculator');await validate('calculator');
   await page.evaluate(()=>FinchDevice.back());await tap('calculator');
   assert.equal(await page.locator('#calc-value').textContent(),'3.22222222222');
   await tap('close');
   await tap('stats');await tap('privacy');await validate('privacy');await tap('stats');await tap('reset');
   await page.evaluate(()=>{window.simulateFull=true});
   await tap('confirmReset');
   await page.getByText('Couldn’t reset progress').waitFor();
   await tap('close');
   assert.equal(await page.evaluate(()=>xp()),80);
   await page.reload();assert.equal(await page.evaluate(()=>xp()),80);
   await tap('stats');await tap('reset');await tap('confirmReset');
   await page.locator('dialog').waitFor({state:'hidden'});
   await page.reload();assert.equal(await page.evaluate(()=>xp()),0);
   await page.evaluate(()=>{window.simulateFull=true;run('bookmark')});
   assert.ok(await page.locator('#storage-warning').isVisible());
   await page.evaluate(()=>{window.simulateFull=false;run('bookmark')});
   assert.ok(await page.locator('#storage-warning').isHidden());
   await validate('reset');
   if(width===320){
     // A returning learner has a large score, large type, and leaves the
     // progress dialog open while the phone is asleep across midnight.
     await page.evaluate(()=>{
       const p=current(),q=bank.find(q=>q.level===1&&q.numeric);
       p.attempts=9000;p.correct=7890;
       for(let i=0;i<101;i++)state.days[day(i)]=88;
       p.practice.all=makeRound([q.id],'Practice','all');
       render(true);
     });
     const session=await context.newCDPSession(page);
     for(const w of [320,360,390])for(const standard of [16,21,24]){
       await page.setViewportSize({width:w,height:680});
       await session.send('Page.setFontSizes',{fontSizes:{standard}});
       const fits=await page.evaluate(w=>document.documentElement.scrollWidth===w&&
         [...document.querySelectorAll('#status button,.progress button')].every(b=>{
           const box=b.getBoundingClientRect();
           return box.left>=0&&box.right<=w;
         }),w);
       assert.ok(fits,'Clipped controls at width '+w+', font '+standard);
     }
     await tap('stats');
     await page.clock.setFixedTime(new Date('2026-12-18T00:01:00+04:00'));
     await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
     assert.deepEqual(await page.locator('.goalvalue strong').allTextContents(),['0','0']);
     await tap('close');
   }
   assert.deepEqual(errors,[]);
   console.log('Passed',kind,width,height);
 }catch(e){
   await page.screenshot({path:out+'/'+width+'-error.png'});console.error(width,errors,e.message);throw e;
 }finally{await context.close()}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME,headless:true,args:['--disable-background-networking','--disable-sync','--no-first-run']});
 try{
  const sizes=[[320,568,1,'android'],[440,956,3,'apple'],[412,915,2.625,'android'],[820,1180,2,'apple'],[1032,1376,2,'apple'],[844,390,1,'android'],[360,640,3,'android']];
  for(let i=0;i<sizes.length;i+=3){
   const results=await Promise.allSettled(sizes.slice(i,i+3).map(args=>check(browser,...args)));
   if(results.some(x=>x.status==='rejected'))process.exitCode=1;
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
