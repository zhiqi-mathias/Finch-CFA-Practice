// Only the native app can supply this store. Never fall back to browser data.
window.FinchDevice=(()=>{
 const android=window.FinchAndroid,apple=window.webkit?.messageHandlers;
 const warning=()=>document.getElementById('storage-warning');
 let last=Promise.resolve(true);
 function failed(){
   warning().hidden=false;
   return false;
 }
 function read(){
   try{
     if(android){
       const saved=android.read();
       if(typeof saved!=='string')throw Error('Unable to read progress');
       return saved;
     }
     if(!apple?.progress||window.finchInitial===undefined)throw Error('No device storage');
     const bytes=Uint8Array.from(atob(window.finchInitial),ch=>ch.charCodeAt(0));
     delete window.finchInitial;
     return new TextDecoder().decode(bytes);
   }catch(e){
     // The appearance script reads progress before the body is parsed.
     document.addEventListener('DOMContentLoaded',()=>{
       warning().textContent='Could not read saved progress. Reopen Finch to retry. Changes here are temporary.';
       failed();
     },{once:true});
     throw e;
   }
 }
 function write(text){
   try{
     const result=android?android.save(text):apple.progress.postMessage(text);
     const pending=Promise.resolve(result).catch(()=>false).then(ok=>{
       if(pending===last)warning().hidden=ok===true;
       return ok===true;
     });
     last=pending;
   }catch{last=Promise.resolve(failed())}
   return last;
 }
 function feedback(kind){
   try{
     if(android)android.feedback(kind);
     else apple.feedback.postMessage(kind);
   }catch{}
 }
 function privacy(){
   show('Privacy & storage',`<h3>Only on this device</h3>
    <p>Finch works offline. No account, ads, analytics or tracking. The app never sends your study data to us or anyone else.</p>
    <p>Your answers, scores, settings and review lists are kept in this app’s private storage and excluded from cloud backup. Anyone who can open this app on this device can see this progress.</p>
    <p>To erase your progress, open Your progress and choose Reset progress. Deleting the app removes its local files. Progress cannot be recovered on another device.</p>
    <p>Finch is an independent study tool. Its practice content is original and is not endorsed by the exam providers.</p>
    <details><summary>Mobile privacy policy</summary>${el('policy').innerHTML}</details>
    <p class="mini">For support or privacy questions, visit this address in a browser when online.</p>
    <p class="support-url">github.com/zhiqi-mathias/Finch-CFA-Practice/issues</p>
    <details><summary>Open-source licenses</summary>${el('credits').innerHTML}</details>
    ${btn('Your progress','stats','quiet')}${btn('Done','close')}`,'privacy');
 }
 // A pocket calculator that keeps its working while the same card is open.
 // Evaluate one operation at a time. No expression evaluation or code execution.
 // A calculated result starts fresh on the next digit but is still an
 // operand for a pending operation, e.g. 80 × 5 % = .
 let active,entry,previous,operation,replace,waiting;
 function clear(){entry='0';previous=null;operation='';replace=true;waiting=false}
 const math={'+':(a,b)=>a+b,'−':(a,b)=>a-b,'×':(a,b)=>a*b,'÷':(a,b)=>a/b,'xʸ':(a,b)=>a**b};
 function format(n){return Number.isFinite(n)?String(Number(n.toPrecision(12))):'Error'}
 function press(k){
   if(k==='AC'||entry==='Error')clear();
   if(/^[0-9.]$/.test(k)){
     if(replace)entry='0';
     replace=waiting=false;
     if(k==='.'&&entry.includes('.'))return;
     if(entry.length<15)entry=k!=='.'&&/^-?0$/.test(entry)?entry.slice(0,-1)+k:entry+k;
   }else if(k==='⌫'){
     if(waiting)return;
     if(replace)entry='0';
     else entry=entry.slice(0,-1).replace(/^-?$/,'0');
   }else if(k==='±'){
     if(waiting||entry==='0'){entry='0';replace=false}
     entry=entry.startsWith('-')?entry.slice(1):'-'+entry;
     waiting=false;
   }else if(k==='√'||k==='%'){
     entry=format(k==='√'?Math.sqrt(Number(entry)):Number(entry)/100);
     replace=true;waiting=false;
   }else if(Object.hasOwn(math,k)||k==='='){
     if(operation&&!waiting)entry=format(math[operation](previous,Number(entry)));
     waiting=k!=='='&&entry!=='Error';
     previous=waiting?Number(entry):null;
     operation=waiting?k:'';
     replace=true;
   }
   el('calc-pending').textContent=operation?previous+' '+operation:'';
   el('calc-value').textContent=entry;
 }
 function calculator(){
   const card=here(session());
   const q=card&&lookup(card.id);
   if(!q||(!q.numeric&&!q.essay))return;
   const prompt=q.essay?examHTML(q.group.data.parts.find(p=>p.is_calculation).prompt.replaceAll('**','')):q.q;
   if(card!==active){active=card;clear()}
   const keys='AC ⌫ ± ÷ 7 8 9 × 4 5 6 − 1 2 3 + 0 . % = √ xʸ'.split(' ');
   show('Calculator',`<p class="calc-prompt">${prompt}</p>
     <div class="calc-screen"><small id="calc-pending">${operation?previous+' '+operation:''}</small>
     <output id="calc-value">${entry}</output></div>
     <div class="keypad">${keys.map(k=>`<button data-key="${k}">${k}</button>`).join('')}${btn('Done','close')}</div>`,'calculator');
   dialog.querySelector('.keypad').addEventListener('click',e=>{
     if(e.target.dataset.key)press(e.target.dataset.key);
   });
 }
 function back(){
   if(dialog.open){if(dialog.dataset.type!=='resetting')dialog.close();return true}
   if(page==='review'&&study().review){run('exit');return true}
   if(page!=='practice'){run('nav','practice');return true}
   return false;
 }
 function systemDark(){
   try{return android?.systemDark?.()}catch{return undefined}
 }
 function appearance(mode){
   try{
     if(android)android.appearance?.(mode);
     else apple?.appearance?.postMessage(mode);
   }catch{}
 }
 return {read,write,feedback,back,privacy,calculator,systemDark,appearance,
   privacyButton:()=>btn('Privacy & storage','privacy','textlink privacy-link'),
   calcButton:()=>btn('Calculator','calculator','calc-button')};
})();
