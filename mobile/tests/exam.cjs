// Actual rendered controls in the shipped offline HTML, with an in-memory
// stand-in for each native private file. No network and no reads of the bank.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),path=require('node:path');
const file=pathToFileURL(process.env.FINCH_DOCUMENT||path.resolve(__dirname,'../build/www/finch.html')).href;
const {mkdirSync}=require('node:fs');
const out=path.resolve(__dirname,'../build/exams');
mkdirSync(out,{recursive:true});
async function exercise(browser,platform,width){
 const context=await browser.newContext({offline:true,isMobile:true,hasTouch:true,viewport:{width,height:800},reducedMotion:'reduce'});
 const page=await context.newPage(),errors=[];
 page.setDefaultTimeout(4500);
 page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(platform=>{
   const save=v=>{sessionStorage.data=v;return true};
   if(platform==='android')window.FinchAndroid={read:()=>sessionStorage.data||'',save,feedback(){}};
   else {
     window.finchInitial=btoa(unescape(encodeURIComponent(sessionStorage.data||'')));
     window.webkit={messageHandlers:{progress:{postMessage:async v=>save(v)},feedback:{postMessage(){}}}};
   }
 },platform);
 await page.goto(file);
 const tap=async(act,val,root='')=>{
   const locator=page.locator(root+' [data-act="'+act+'"]'+(val!==undefined?'[data-value="'+val+'"]':'')+':visible').first();
   await locator.scrollIntoViewIfNeeded();await locator.tap();
 };
 const open=async id=>{
   await tap('settings');await tap('level',id,'dialog');
   if(await page.locator('dialog[open]').count())await tap('close',undefined,'dialog');
 };
 const fits=async()=>assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
 const capture=async name=>page.screenshot({path:path.join(out,platform+'-'+name+'.png')});
 await tap('examMode','exam');await tap('examStart','single');
 assert.equal(await page.locator('[data-act=pick]').count(),3);
 await tap('pick',1);await tap('advance');await fits();
 await open('2');await tap('examMode','exam');await tap('examStart','sets');
 assert.ok(await page.locator('.exam-case').count());
 await fits();await capture('set');
 await tap('pick',0);await tap('advance');await tap('advance');
 await page.reload();assert.match(await page.locator('.exam-caption').innerText(),/2 of 4/);
 await open('3');await tap('pathway','wealth');
 await tap('examMode','exam');await tap('examStart','written');await tap('toggleTheme');
 assert.equal(await page.locator('textarea').count(),3);
 assert.equal(await page.locator('.exam-check').count(),0);
 await fits();await capture('written');
 await tap('calculator');assert.ok(await page.locator('#calc-value').count());await tap('close',undefined,'dialog');
 await tap('essayChoice');
 for(let i=0;i<3;i++)await page.locator('textarea').nth(i).fill('Line '+i+'\n<notes> & facts');
 await page.reload();
 assert.equal(await page.locator('textarea').nth(1).inputValue(),'Line 1\n<notes> & facts');
 await tap('essaySubmit');assert.ok(await page.locator('.exam-check').count()>=6);
 await page.locator('.exam-check input:enabled').first().check();
 const score=await page.locator('#exam-score').innerText();
 await page.reload();assert.equal(await page.locator('#exam-score').innerText(),score);
 await fits();await tap('essaySubmit');await page.locator('.result').waitFor();
 await tap('program','FRM');await tap('examMode','exam');await tap('examStart','single');
 assert.equal(await page.locator('[data-act=pick]').count(),4);
 await open('frm2');await tap('examMode','exam');await tap('examStart','single');
 assert.equal(await page.locator('[data-act=pick]').count(),4);
 await fits();await capture('frm2');
 assert.deepEqual(errors,[]);
 await context.close();
 console.log(platform,width,'passed offline case, resume, draft, calculator, rubric, night mode, both FRM parts');
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME,headless:true});
 try{await exercise(browser,'android',360);await exercise(browser,'ios',390)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
