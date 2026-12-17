// Offline learner journeys. Interact through rendered controls, never the
// question bank or app functions. Only the simulated file survives relaunch.
const {chromium}=require('playwright-core');
const {pathToFileURL}=require('node:url');
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const doc=pathToFileURL(process.env.FINCH_DOCUMENT||path.resolve(__dirname,'../build/www/finch.html')).href;
const out=path.resolve(__dirname,'../build/journeys');
fs.mkdirSync(out,{recursive:true});

async function journey(browser,platform,width,height){
 const portrait={width,height},landscape={width:height,height:width};
 let context,page,cdp,launches=0,presses=0,swipes=0;
 const errors=[];
 const locate=s=>page.locator(s).first();
 const text=s=>locate(s).innerText();
 async function launch(){
   let file='';
   if(context){
     file=await page.evaluate(()=>window.phone.file);
     assert.ok(file);
     await context.close();
   }
   launches++;
   context=await browser.newContext({viewport:portrait,offline:true,hasTouch:true,isMobile:true,
     deviceScaleFactor:2,serviceWorkers:'block',timezoneId:'Asia/Dubai'});
   page=await context.newPage();
   page.setDefaultTimeout(4000);
   page.on('pageerror',e=>errors.push(e.message));
   page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,180))});
   page.on('request',e=>{if(/^https?:|^wss?:/.test(e.url()))errors.push(e.url())});
   await page.addInitScript(({platform,file})=>{
     const phone=window.phone={file};
     const save=data=>{if(phone.full)return false;phone.file=data;return true};
     if(platform==='android')window.FinchAndroid={read:()=>file,save,feedback(){}};
     else{
       window.finchInitial=btoa(unescape(encodeURIComponent(file)));
       window.webkit={messageHandlers:{progress:{postMessage:async data=>save(data)},feedback:{postMessage(){}}}};
     }
   },{platform,file});
   cdp=await context.newCDPSession(page);
   await cdp.send('Network.enable');
   await cdp.send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
   await cdp.send('Network.setBlockedURLs',{urls:['http://*','https://*','ws://*','wss://*']});
   await page.goto(doc);
   await locate('#workspace button').waitFor();
   await page.evaluate(()=>document.fonts.ready.then(()=>true));
   assert.equal(await page.evaluate(()=>navigator.onLine),false);
   assert.deepEqual(errors,[]);
 }
 async function swipe(x,y,distance){
   // A finger drag on the screen, including the fixed navigation and dialog
   // boundaries. A covered control must be reachable without DOM scrolling.
   const send=(type,points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points});
   await send('touchStart',[{x,y}]);
   for(let i=1;i<=6;i++){
     await send('touchMove',[{x,y:y+distance*i/6}]);
     await page.waitForTimeout(16);
   }
   await page.waitForTimeout(100);
   await send('touchEnd',[]);
   await page.waitForTimeout(85);
   swipes++;
 }
 async function tap(selector){
   const button=locate(selector);
   await button.waitFor();
   for(let i=0;i<9;i++){
     const pos=await button.evaluate(b=>{
       const box=b.getBoundingClientRect(),dlg=b.closest('dialog'),fixed=b.closest('nav');
       const bounds=dlg?.getBoundingClientRect();
       const top=bounds?.top??0,bottom=bounds?.bottom??(fixed?innerHeight:
         document.querySelector('#nav').getBoundingClientRect().top-document.querySelector('#storage-warning').offsetHeight);
       const x=box.x+box.width/2,y=box.y+box.height/2;
       const visible=b.contains(document.elementFromPoint(x,y));
       return {x,y,top,bottom,visible,origin:bounds?bounds.left+12:innerWidth/2};
     });
     if(pos.visible){
       await page.touchscreen.tap(pos.x,pos.y);
       presses++;
       // Let dialogs finish their entrance animation before the next touch.
       await page.evaluate(()=>Promise.allSettled(document.getAnimations().map(a=>a.finished)).then(()=>true));
       return;
     }
     const {top,bottom,origin,y}=pos;
     if(i===8)throw Error('Unreachable control '+selector+' '+JSON.stringify(pos));
     const distance=Math.min(bottom-top-55,Math.abs(y-(bottom+top)/2)+18);
     const up=y>(bottom+top)/2;
     await swipe(origin,up?bottom-24:top+24,up?-distance:distance);
   }
 }
 const act=(name,value,scope='')=>tap(scope+'[data-act="'+name+'"]'+(value==null?'':'[data-value="'+value+'"]')+':visible');
 const close=()=>act('close',null,'dialog[open] ');
 const nav=t=>act('nav',t,'#nav ');
 const pick=t=>tap('.answer:has-text("'+t+'")');
 const question=()=>text('#question');
 const photo=label=>page.screenshot({path:path.join(out,platform+'-'+label+'.png')});
 try{
   await launch();
   assert.match(await question(),/fixed-rate bond/);
   await act('sound');
   await act('stats');
   await act('edit',null,'dialog ');
   await tap('#target');
   await locate('#target').fill('0');
   await tap('#goalform button');
   assert.ok(await locate('#target:invalid').count());
   await locate('#target').fill('2');
   await tap('#goalform button');
   await act('bookmark');
   await pick('It decreases');
   await launch();
   assert.match(await text('.answer.selected'),/It decreases/);
   assert.match(await text('.goalvalue'),/0\s*\/\s*2/);
   assert.ok(await locate('[aria-label="Enable sounds"]').count());
   await act('advance');
   await act('explain');await act('flip');await act('guess');
   assert.match(await text('dialog'),/Simple explanation/);
   await photo('guessed');
   await close();
   await nav('review');await act('reviewType','saved');await act('reviewAll');
   await pick('It increases');
   await nav('review'); // Retapping the current tab must keep the round.
   assert.match(await text('.answer.selected'),/It increases/);
   await launch();
   assert.match(await text('.answer.selected'),/It increases/);
   await act('advance');
   assert.match(await text('.feedback'),/Not quite/);
   await act('flip');await act('advance');await act('again');
   assert.match(await text('.review-tabs .active'),/Saved/);
   assert.match(await text('.goalvalue'),/2\s*\/\s*2/);
   await act('reviewType','missed');await act('reviewAll');
   await pick('It decreases');await act('advance');await act('advance');await act('again');
   assert.match(await text('#workspace'),/No mistakes to review/);
   await act('reviewType','guessed');
   assert.match(await text('.reviewlist'),/fixed-rate bond/);
   await nav('practice');
   for(const [program,level] of [['FRM','frm2'],['CAIA','caia2'],['CFP'],['CFA','2'],['CFA','3']]){
     await act('program',program,'#mobile-exams ');
     assert.ok(await question());
     if(!level)continue;
     await act('settings',null,'.quick ');
     await act('level',level,'dialog ');
     if(level!=='3'){await close();assert.ok(await question())}
   }
   await act('pathway','private');
   const original=await question();
   await act('settings',null,'.quick ');
   for(const path of ['wealth','pm','private'])await locate('#mobile-pathway').selectOption(path);
   await close();assert.equal(await question(),original);
   await nav('tests');await act('size','10');await act('start');
   const prompt=await question();
   await act('pick','0');await page.setViewportSize(landscape);
   assert.equal(await question(),prompt);
   const answer=await text('.answer.selected');
   await photo('rotation');
   await launch();
   assert.equal(await question(),prompt);
   assert.equal(await text('.answer.selected'),answer);
   await act('exit');await close();
   assert.equal(await question(),prompt);
   await act('advance');
   const feedback=await text('.feedback');
   await nav('practice');await nav('tests');
   assert.equal(await text('.feedback'),feedback);
   const points=await text('[title="Experience points"]');
   await page.evaluate(()=>{window.phone.full=true});
   await act('stats');await act('reset');await act('confirmReset');
   assert.match(await text('dialog'),/Couldn’t reset/);
   await photo('failed-reset');
   await close();
   assert.equal(await text('[title="Experience points"]'),points);
   await launch();
   assert.equal(await text('.feedback'),feedback);
   assert.equal(await text('[title="Experience points"]'),points);
   await act('stats');await act('reset');await act('confirmReset');
   await locate('dialog').waitFor({state:'hidden'});
   await launch();
   assert.match(await question(),/fixed-rate bond/);
   assert.equal(await text('[title="Experience points"]'),'0 XP');
   assert.match(await text('.goalvalue'),/0\s*\/\s*20/);
   await nav('review');assert.match(await text('.review-tabs'),/Saved\s*\(0\)/);
   assert.deepEqual(errors,[]);
   console.log('Passed',platform,{launches,presses,swipes,errors:errors.length});
 }catch(e){
   if(page&&!page.isClosed())await photo('failure');
   console.error(platform,{launches,presses,swipes,errors},e);throw e;
 }finally{await context?.close()}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME,headless:true,
   args:['--disable-background-networking','--disable-sync','--no-first-run']});
 try{
   const results=await Promise.allSettled([journey(browser,'android',320,568),journey(browser,'apple',390,760)]);
   if(results.some(x=>x.status==='rejected'))process.exitCode=1;
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
