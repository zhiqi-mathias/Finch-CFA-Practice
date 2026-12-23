'use strict';
const el=id=>document.getElementById(id);
const dialog=el('modal'),letters='ABCD';
const capitalize=s=>s[0].toUpperCase()+s.slice(1);
const fmt=n=>n.toLocaleString('en-US');
const day=(ago=0)=>{let d=new Date();d.setDate(d.getDate()-ago);return [d.getFullYear(),d.getMonth()+1,d.getDate()].join('-')};
const rounds=()=>({topic:'all',practice:{},tests:null,review:null,history:[]});
const reviewLists={
 missed:{label:'Mistakes',empty:'No mistakes to review',hint:'Any question you miss stays here until you answer it correctly.'},
 guessed:{label:'Guessed',empty:'No guesses to review',hint:'After a correct answer, open Show explanation and choose “I guessed” to practice it again.'},
 saved:{label:'Saved',empty:'No saved questions yet',hint:'Use the bookmark on a question to save it here.'}
};
const profile=()=>({...rounds(),missed:[],guessed:[],saved:[],seen:{},attempts:0,correct:0});
const defaults=()=>({
  version:4,level:1,mode:'Standard',daily:20,days:{},sound:true,theme:'system',tab:'practice',
  levels:Object.fromEntries(trackIds.map(id=>[id,profile()])),
  lastLevel:Object.fromEntries(Object.entries(programs).map(([name,ids])=>[name,ids[0]]))
});
const current=()=>state.levels[state.level];
const pathways={
 pm:['trend','Bond strategies, credit risk and active equity'],
 private:['layers','Buyouts, private funds and infrastructure'],
 wealth:['star','Retirement, taxes and household goals']
};
const pathKeys=Object.keys(pathways);
// Retired exercises point to the surviving treatment of the same skill for
// bookmarks and mistakes. Never apply an old grade to replacement material.
const redirects=new Map(Object.entries({
 y27_1_quant_precision:'1quant3',y27_1_ethics_II:'1ethics0',
 y27_2_econ_ppp:'2econ0',y27_2_bond_oas:'2bond2',y27_2_deriv_swap:'2deriv1',
 y27_3_build_liquidity:'3build0',y27_3_pm_index:'3build2',
 y27_3_pm_execution:'3build5',y27_3_pm_endowment:'3build0',
 math62:'math19',math73:'math42'
}));
// Unanswered slots in an older round may use the new task in the same pool.
const replacements=new Map(Object.entries({
 y27_1_quant_precision:'y27_1_quant_modelrisk',y27_2_econ_ppp:'y27_2_econ_carry',
 y27_2_bond_oas:'y27_2_bond_conversion',y27_2_deriv_swap:'y27_2_deriv_par',
 y27_3_build_liquidity:'y27_3_build_fees',y27_3_pm_index:'y27_3_pm_lending',
 y27_3_pm_execution:'y27_3_pm_participation',y27_3_pm_endowment:'y27_3_pm_roll'
}));
function migratedId(id){
 if(typeof id!=='string')return null;
 const [family,variant]=id.split('-');
 return redirects.has(family)?redirects.get(family)+'-'+variant:id;
}
function restore(prior){
 const data=defaults();
 if(!prior?.levels)return data;
 const legacy=!prior.version||prior.version===1;
 const natural=n=>Number.isSafeInteger(n)&&n>=0;
 if(trackIds.includes(prior.level))data.level=prior.level;
 for(const [name,ids] of Object.entries(programs)){
   if(ids.includes(prior.lastLevel?.[name]))data.lastLevel[name]=prior.lastLevel[name];
 }
 data.lastLevel[programOf(data.level)]=data.level;
 if(['Standard','Simple'].includes(prior.mode))data.mode=prior.mode;
 if(['practice','tests','review'].includes(prior.tab))data.tab=prior.tab;
 if(natural(prior.daily)&&prior.daily>=1&&prior.daily<=500)data.daily=prior.daily;
 if(typeof prior.sound==='boolean')data.sound=prior.sound;
 if(validAppearance(prior.theme))data.theme=prior.theme;
 for(const [date,n] of Object.entries(prior.days??{})){
   if(/^\d{4}-(?:[1-9]|1[0-2])-(?:[1-9]|[12]\d|3[01])$/.test(date)&&natural(n))data.days[date]=n;
 }
 for(const level of trackIds){
   const src=prior.levels[level],dest=data.levels[level];
   if(!src)continue;
   const valid=id=>lookup(id)?.level===level;
   if(natural(src.attempts))dest.attempts=src.attempts;
   if(natural(src.correct))dest.correct=Math.min(dest.attempts,src.correct);
   for(const key of Object.keys(reviewLists)){
     if(Array.isArray(src[key]))dest[key]=[...new Set(src[key].map(id=>legacy?migratedId(id):id).filter(valid))];
   }
   for(const [id,time] of Object.entries(src.seen??{})){
     if(valid(id)&&natural(time)&&(!legacy||migratedId(id)===id))dest.seen[id]=time;
   }
   restoreRounds(src,dest,level,'',legacy,prior.version<4);
   if(level===3){
     if([...pathKeys,'all'].includes(src.pathway))dest.pathway=src.pathway;
     dest.paths={};
     for(const path of pathKeys){
       if(src.paths?.[path]||path===dest.pathway){
         dest.paths[path]=rounds();
         restoreRounds(src.paths?.[path]??{},dest.paths[path],level,path,legacy,prior.version<4);
       }
     }
   }
 }
 return data;
}
function restoreRounds(src,dest,level,path,legacy,olderChoices){
 const allowed=t=>!path||!pathKeys.includes(t)||t===path;
 restoreExam(src,dest,level,allowed);
 const topics=['all',...(isCfa(level)?['new27']:[]),...topicKeys[level].filter(allowed)];
 if(path)topics.push('core');
 if(topics.includes(src.topic))dest.topic=src.topic;
 function read(round,practiceTopic){
   if(!topics.includes(round?.topic)||!Array.isArray(round.cards)||!Number.isInteger(round.index)||
      round.index<0||round.index>=round.cards.length||typeof round.done!=='boolean'||
      (round.done&&round.index!==round.cards.length-1)||(practiceTopic&&practiceTopic!==round.topic))return null;
   const cards=[],used=new Set();
   for(const c of round.cards){
     if(typeof c?.id!=='string')return null;
     const id=legacy?c.id.replace(/^(.+)(?=-\d+$)/,family=>replacements.get(family)??family):c.id;
     const q=lookup(id),i=cards.length,t=round.topic;
     const moved=t==='cvol'&&q?.family==='caia2:currency-compounded-return'&&(olderChoices||c.moved===true);
     if(!q||q.level!==level||!allowed(q.topic)||used.has(q.id)||
        !(moved||t==='all'||t===q.topic||(t==='core'&&!pathKeys.includes(q.topic))||(t==='new27'&&q.added27)))return null;
     if(!Array.isArray(c.order)||c.order.length!==q.choices.length||!q.choices.every((_,k)=>c.order.includes(k))||
        (c.pick!==null&&!c.order.includes(c.pick))||typeof c.graded!=='boolean'||
        (c.graded&&c.pick===null)||((i<round.index||round.done)&&!c.graded)||
        (i>round.index&&(c.graded||c.pick!==null)))return null;
     const changed=legacy&&(id!==c.id||migratedId(q.id)!==q.id||q.family==='math31');
     if(changed&&c.graded)return null;
     const pick=changed?null:c.pick;
     const order=legacy&&pick===null?shuffle(c.order):c.order;
     const card={id:q.id,order,pick,graded:c.graded};
     if(moved)card.moved=true;
     if(q.numeric&&pick!==null){
       if(isCfa(level)&&(legacy||c.original===true))card.original=true;
       else if(olderChoices||c.earlier===true){
         // A saved index no longer identifies a specific wrong number.
         // Keep the grade, but never assign a new distractor to that attempt.
         if(c.graded)card.earlier=true;
         else card.pick=null;
       }
     }
     cards.push(card);used.add(q.id);
   }
   return {cards,title:practiceTopic?'Practice':'Question',topic:round.topic,index:round.index,done:round.done};
 }
 for(const t of topics){
   const round=read(src.practice?.[t],t);
   if(round)dest.practice[t]=round;
 }
 dest.tests=read(src.tests);
 dest.review=read(src.review);
 if(dest.review&&typeof src.review.list==='string'&&Object.hasOwn(reviewLists,src.review.list))dest.review.list=src.review.list;
 if(Array.isArray(src.history))for(const h of src.history){
   if(h&&topics.includes(h.topic)&&Number.isSafeInteger(h.score)&&Number.isSafeInteger(h.length)&&
      h.length>0&&h.score>=0&&h.score<=h.length&&typeof h.date==='string'&&/^[A-Za-z0-9 .,-]{1,30}$/.test(h.date)){
     dest.history.push({score:h.score,length:h.length,topic:h.topic,date:h.date});
   }
 }
}
let state=defaults(),noticeTimer,audioCtx;
if(loadError)notice(loadError);
if(initialProfile)try{state=restore(initialProfile)}catch{persistent=false;notice('Could not read saved progress. Changes will last for this visit only.')}
initialProfile=null;
let page=state.tab,reviewView='missed',size=20;
const pathway=()=>state.level===3?current().pathway:'';
const needsPathway=()=>state.level===3&&!pathway();
const focused=()=>pathKeys.includes(pathway());
// Keep existing Level III rounds under All pathways. Review lists stay level-wide.
const study=()=>focused()?current().paths[pathway()]:current();
const activeTopic=()=>page==='tests'&&study().tests?study().tests.topic:study().topic;
const pathwayLabel=()=>topics[pathway()]||'All pathways';
function topicLabel(t){
 if(t==='new27')return '2027 additions';
 if(t==='core')return 'Core only';
 if(t==='all')return focused()?'Core + '+pathwayLabel():'All topics';
 return topicName(state.level,t);
}
const allowed=t=>!needsPathway()&&(!focused()||!pathKeys.includes(t)||t===pathway());
const reviewIds=kind=>current()[kind].filter(id=>{
 const q=lookup(id);
 return q?.level===state.level&&allowed(q.topic);
});
const defaultReview=()=>study().review?.list||Object.keys(reviewLists).find(key=>reviewIds(key).length)||'missed';
if(page==='review')reviewView=defaultReview();
const today=()=>state.days[day()]||0;
const xp=()=>Object.values(state.levels).reduce((sum,p)=>sum+p.correct*10,0);
function streak(){let i=today()?0:1,days=0;while(state.days[day(i++)])days++;return days}
function save(){
  state.tab=page;
  if(!persistent)return;
  try{
    const text=JSON.stringify(state);
    if(device)device.write(text);
    else localStorage.setItem(saveKey,text);
  }
  catch{if(persistent){persistent=false;notice('Progress will last for this visit only.')}}
}
function notice(msg){
  clearTimeout(noticeTimer);el('toast').textContent=msg;el('toast').classList.add('show');
  noticeTimer=setTimeout(()=>el('toast').classList.remove('show'),2100);
}
function play(kind){
  if(device&&(kind==='right'||kind==='wrong'))device.feedback(kind);
  if(!state.sound)return;
  try{
    audioCtx??=new(window.AudioContext||window.webkitAudioContext)();
    if(audioCtx.state==='suspended')audioCtx.resume().catch(()=>{});
    const notes={right:[587,740,880],wrong:[330,261],done:[523,659,784,1047],on:[659,784],pick:[523]}[kind];
    notes.forEach((hz,i)=>{
      const t=audioCtx.currentTime+i*.075,osc=audioCtx.createOscillator(),amp=audioCtx.createGain(),end=kind==='pick'?.055:.24;
      osc.frequency.value=hz;osc.type='sine';
      amp.gain.setValueAtTime(0,t);amp.gain.linearRampToValueAtTime(kind==='pick'?.027:.067,t+.01);
      amp.gain.exponentialRampToValueAtTime(.0001,t+end);osc.connect(amp);amp.connect(audioCtx.destination);
      osc.start(t);osc.stop(t+end+.01);
    });
  }catch{}
}
function shuffle(a){
 const result=a.slice();
 for(let i=result.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[result[i],result[j]]=[result[j],result[i]]}
 return result;
}
function countBy(items,fn){
 const map=new Map();
 for(const i of items){const k=fn(i);map.set(k,(map.get(k)||0)+1)}
 return map;
}
const pool=(topic=study().topic)=>bank.filter(q=>q.level===state.level&&allowed(q.topic)&&
 (topic==='all'||q.topic===topic||(topic==='new27'&&q.added27)||(topic==='core'&&state.level===3&&!pathKeys.includes(q.topic))));
const pathwayCount=n=>Math.round(n*blueprint[3].path[2]/100);

// Round cumulative quotas with one offset so every draw totals exactly n.
// This gives small topics a fair chance even in ten-question sets.
function mixCounts(n,coreOnly=false){
 const rows=shuffle(samplingTargets(state.level).filter(([key])=>!coreOnly||key!=='path'));
 const total=rows.reduce((sum,[key,target])=>sum+target,0);
 const offset=Math.random(),counts={};
 let weight=0,assigned=0;
 for(const [key,percent] of rows){
   weight+=percent;
   const target=weight===total?n:Math.floor(n*weight/total+offset);
   counts[key]=target-assigned;
   assigned=target;
 }
 return counts;
}
function draw(n,topic,first){
 const available=pool(topic);
 if(!available.length)return [];
 if(topic!=='all'&&topic!=='core')return sample(n,available);
 const groups=new Map();
 for(const q of available){
   const key=pathKeys.includes(q.topic)?'path':q.topic;
   if(!groups.has(key))groups.set(key,[]);
   groups.get(key).push(q);
 }
 const firstId=first&&isCfa(state.level)&&topic==='all'&&!focused()?['','1bond0-0','2equity0-0','3alloc0-0'][state.level]:null;
 let lead=null;
 const ids=[];
 for(const [key,count] of Object.entries(mixCounts(n,topic==='core'))){
   if(!count)continue;
   const questions=groups.get(key)||[];
   const fixed=firstId&&questions.some(q=>q.id===firstId);
   const selected=sample(count,questions,fixed?firstId:null);
   if(fixed||(first&&focused()&&key==='path'))lead=selected.shift();
   ids.push(...selected);
 }
 // A short subject pool may run out before a long mixed test is full.
 if(ids.length+Number(!!lead)<Math.min(n,available.length)){
   const taken=new Set([...ids,lead]);
   ids.push(...sample(n-ids.length-Number(!!lead),available.filter(q=>!taken.has(q.id))));
 }
 return lead?[lead,...shuffle(ids)]:shuffle(ids);
}
function sample(n,available,firstId=null){
 const p=current(),ids=[];
 const families=new Map();
 for(const q of available){
   if(!families.has(q.family))families.set(q.family,[]);
   families.get(q.family).push(q);
 }
 const seen=Object.keys(p.seen).map(k=>byID.get(k)).filter(Boolean);
 const uses=countBy(seen,q=>q.family);
 const points=new Map();
 for(const list of families.values()){
   list.sort((a,b)=>(p.seen[a.id]||0)-(p.seen[b.id]||0));
   if(list.length>1){
    const unseen=shuffle(list.filter(q=>!p.seen[q.id]));
    list.splice(0,unseen.length,...unseen);
   }
 }
 const picked=new Map();
 while(ids.length<Math.min(n,available.length)){
   let candidates=shuffle([...families.values()].filter(f=>f.length).map(f=>f[0]));
   if(!candidates.length)break;
   function penalty(q){
    const rep=picked.get(q.family)||0;
    return 500*rep+(p.seen[q.id]?60:0)+(points.get(q.topic)||0)*12+Math.min(uses.get(q.family)||0,8);
   }
   candidates.sort((a,b)=>penalty(a)-penalty(b));
   const q=firstId&&ids.length===0?byID.get(firstId):candidates[0];
   const variants=families.get(q.family);
   variants.splice(variants.indexOf(q),1);
   ids.push(q.id);points.set(q.topic,(points.get(q.topic)||0)+1);
   picked.set(q.family,(picked.get(q.family)||0)+1);
 }
 return ids;
}
function makeRound(ids,title,topic){
 const cards=ids.map(id=>{
   const q=lookup(id);
   const order=q.fixed||shuffle(q.choices.map((_,index)=>index));
   return {id,order,pick:null,graded:false};
 });
 return {cards,title,topic,index:0,done:false};
}
function session(){
 if(needsPathway())return null;
 if(examActive())return study()[examSlot()]||null;
 let p=study();
 if(page==='practice'){
   if(!p.practice[p.topic])p.practice[p.topic]=makeRound(draw(10,p.topic,current().attempts===0),'Practice',p.topic);
   return p.practice[p.topic];
 }
 return p[page];
}
const here=r=>r?.cards[r.index];
const btn=(text,action,cls='action',val='')=>`<button class="${cls}" data-act="${action}" data-value="${val}">${text}</button>`;
const tool=(name,act,label,cls='',sz=22,val='')=>`<button class="tool ${cls}" title="${label}" aria-label="${label}" data-act="${act}"${val?` data-value="${val}"`:''}>${icon(name,sz)}</button>`;
function segment(items,active,act,cls='',label=''){
 return `<div class="seg ${cls}" role="group" aria-label="${label}">${items.map(([id,text])=>`<button class="${id===active?'active':''}" data-act="${act}" data-value="${id}" aria-pressed="${id===active}">${text}</button>`).join('')}</div>`;
}
function track(cur,total){
 return `<div class="track" role="progressbar" aria-label="Progress" aria-valuemin="0" aria-valuenow="${Math.min(cur,total)}" aria-valuemax="${total}"><i style="width:${Math.min(100,cur*100/total)}%"></i></div>`;
}
const nightMode=()=>document.documentElement.dataset.theme==='dark';
function updateAppearance(){
 applyAppearance(state.theme);
 const button=el('theme-toggle');
 button.title=nightMode()?'Switch to light mode':'Switch to night mode';
 button.setAttribute('aria-pressed',String(nightMode()));
 for(const choice of document.querySelectorAll('[data-act="theme"]')){
    const selected=choice.dataset.value===state.theme;
    choice.classList.toggle('active',selected);
    choice.setAttribute('aria-pressed',String(selected));
 }
}
function followSystem(){
 if(state.theme==='system')updateAppearance();
}
systemAppearance?.addEventListener('change',followSystem);
window.addEventListener('finchappearance',followSystem);
function header(){
 el('nav').innerHTML=['practice','tests','review'].map(t=>`<button class="${t===page?'active':''}" data-act="nav" data-value="${t}" ${t===page?'aria-current="page"':''}>${icon(t)}${capitalize(t)}</button>`).join('');
 el('status').innerHTML=`<button class="hstat" data-act="stats" title="Daily streak" aria-label="${streak()} day streak. View progress">${icon('fire',25)}${streak()}</button>
 <button class="hstat" data-act="stats" title="Experience points" aria-label="${xp()} experience points. View progress">${icon('bolt',25)}${fmt(xp())} XP</button>
 <div class="line"></div><div class="utilities">
 <button id="theme-toggle" class="tool" data-act="toggleTheme" aria-label="Night mode" aria-pressed="${nightMode()}" title="Switch to ${nightMode()?'light':'night'} mode">${icon('moon',21)}${icon('sun',21)}</button>
 ${tool(state.sound?'on':'off','sound',state.sound?'Mute sounds':'Enable sounds','',21)}</div>`;
}
function goal(){
 const done=today()>=state.daily;
 return scene(done)+`<h2>Daily goal ${tool('edit','edit','Edit daily goal','',16)}</h2><div class="goalvalue"><strong>${fmt(today())}</strong> / ${state.daily}</div>
 <p>${done?'Goal reached!':'questions'}</p>${track(today(),state.daily)}`;
}
function pathwayPicker(){
 return `<div class="subhead"><div class="tag">${icon('practice',18)} CFA Level III</div></div>
 <h1>Choose your pathway</h1>
 <p class="desc">Each mixed practice round includes 7 core questions and 3 from your pathway. Switch anytime in Settings.</p>
 <div class="answers paths" role="group" aria-label="Choose your pathway">
 ${pathKeys.map(k=>btn(`<span class="path-icon">${icon(pathways[k][0],25)}</span>
 <span><strong>${topics[k]}</strong><small>${pathways[k][1]}</small></span>${icon('down',19)}`,'pathway','answer',k)).join('')}
 </div><div class="center explore">${btn('Explore all pathways','pathway','textlink','all')}</div>`;
}
function programBar(){
 const names=Object.keys(programs);
 return segment(names.map(name=>[name,name]),programOf(state.level),'program','programs','Choose exam');
}
function settings(prefix=''){
 const program=programOf(state.level),ids=programs[program];
 const guideName=program==='CFP'?'U.S. guide':'2027 guide';
 const t=activeTopic(),showTopic=page!=='review'&&!needsPathway()&&!examActive();
 const choices=['all',...(isCfa(state.level)?['new27']:[]),...(focused()?['core']:[]),...topicKeys[state.level].filter(allowed)];
 const optionLabel=k=>focused()&&k==='all'?'Core + pathway':focused()&&k===pathway()?'Pathway only':topicLabel(k);
 const levelLabel=program==='FRM'?'Part':'Level';
 return `<div class="field"><div class="name">Exam ${btn(guideName+' '+icon('info',15),'guide','edition')}</div>${programBar()}</div>
 ${ids.length>1?`<div class="field"><div class="name">${levelLabel}</div>${segment(ids.map(id=>[id,partLabel(id)]),state.level,'level','',program+' '+levelLabel)}</div>`:''}
 ${state.level===3?`<div class="field"><label class="name" for="${prefix}pathway">Pathway</label><div class="pick">${icon(pathways[pathway()]?.[0]||'trend',19)}<select id="${prefix}pathway" data-pathway>
 ${needsPathway()?'<option value="" disabled selected>Choose a pathway</option>':''}
 ${[...pathKeys,'all'].map(k=>`<option value="${k}" ${k===pathway()?'selected':''}>${topics[k]||'All pathways'}</option>`).join('')}</select>${icon('down',18)}</div></div>`:''}
 ${showTopic?`<div class="field"><label class="name" for="${prefix}topic">Topic</label><div class="pick">${icon('layers',19)}<select id="${prefix}topic" data-topic aria-label="Topic">
 ${choices.map(k=>`<option value="${k}" ${k===t?'selected':''}>${optionLabel(k)}</option>`).join('')}</select>${icon('down',18)}</div></div>`:''}
 <div class="field"><div class="name">Explanations <button class="info" aria-label="About explanation modes" data-act="modes">${icon('info',17)}</button></div>
 ${segment([['Standard','Standard'],['Simple','Simple']],state.mode,'mode','modes','Explanation detail')}</div>
 <div class="field"><div class="name">Appearance</div>
 ${segment(appearanceOptions,state.theme,'theme','appearance','Appearance')}</div>`;
}
const settingsLabel=()=>page==='practice'?'Practice settings':page==='tests'?'Test settings':'Review settings';
function side(){
 el('mobile-exams').innerHTML=programBar();
 el('goal').innerHTML=goal();
 el('settings').innerHTML=`<h2>${icon('slider',22)}${settingsLabel()}</h2>`+settings();
 const summary=examActive()?(focused()?pathwayLabel():'Exam format'):needsPathway()?'Choose pathway':state.level===3&&(page==='review'||activeTopic()==='all')?pathwayLabel():page==='review'?state.mode:topicLabel(activeTopic());
 el('quick').innerHTML=`<button data-act="settings" class="context${state.level===3?' level3':''}"><b>${trackName(state.level)}</b><span class="dot">·</span>${summary}</button>${btn(icon('slider',18)+'Settings','settings','adjust')}`;
}
const correctCard=c=>c.graded&&c.pick===0;
const score=r=>r.cards.filter(correctCard).length;
function explanation(q,selected){
 if(state.mode==='Simple')return q.simple;
 return q.full+(q.mistake&&selected===q.mistake.value?' '+q.mistake.reason:'');
}
function questionFor(card){
 const q=lookup(card.id);
 if(card.earlier&&q.family==='cfp:tax-equivalent-yield')return earlierYieldExample(q);
 return q;
}
const flipLabel=()=>state.mode==='Simple'?'Show standard':'Simplify';
const sectionLabel=r=>r.title==='Practice'?'Question':r.title;
function question(r){
 let c=here(r),q=questionFor(c),saved=current().saved.includes(c.id),good=c.pick===0,graded=c.graded;
 const choices=c.original?choiceSources.get(c.id).base:q.choices;
 let feedback='';
 if(graded){
  feedback=good?`<div class="feedback ok lined">
    <div class="right-summary" role="status"><h2>${icon('check',23)}Correct!</h2><div class="bonus">${icon('bolt')}+10 XP</div></div>
    ${btn(icon('practice',18)+'Show explanation','explain','explain-link')}
   </div>`:
   `<div class="feedback" role="status"><div class="lined"><h2>${icon('close',21)}Not quite</h2>${btn(flipLabel(),'flip','flip')}</div>
    <p><strong>${letters[c.order.indexOf(0)]} is correct.</strong> ${explanation(q,c.earlier?null:choices[c.pick])}</p>${examComparison(q,c.pick)}</div>`;
 }
 return `${r.exam?`<div class="lined subhead"><span>${trackName(state.level)}</span>${btn('End session','examExit','smallbtn')}</div>`:page==='practice'?'':`<div class="lined subhead"><div class="row">${icon(page)}${page==='tests'?'Test':'Review'} · ${trackName(state.level)}</div>${btn(page==='tests'?'End test':'Back to review','exit','smallbtn')}</div>`}
  <div class="progress"><label>${sectionLabel(r)} ${r.index+1} <span>of ${r.cards.length}</span></label>${track(r.index+1,r.cards.length)}
  ${device&&q.numeric?device.calcButton():''}
  ${tool('bookmark','bookmark',saved?'Remove bookmark':'Bookmark question',saved?'saved':'',23)}</div>
  ${examHeader(q)}<div class="prompt ${q.q.length>135?'long':''}">
   <div class="topic-line"><div class="tag">${icon('trend',18)}${topicLabel(q.topic)}</div>${q.added27?btn('New in Finch','guide','new-card'):''}</div>
   <h1 id="question">${q.q}</h1>
  </div>${c.earlier?'<p class="mini">Answer choices have changed since this attempt. Your score is saved. Only the correct answer is shown.</p>':''}
  <div class="answers${choices.length===4?' four':''}" role="group" aria-labelledby="question">
  ${c.order.map((val,i)=>{
    if(c.earlier&&val!==0)return '';
    const picked=c.pick===val,kind=graded?(val===0?'right':picked?'wrong':''):picked?'selected':'';
    return `<button data-act="pick" data-value="${i}" class="answer ${kind}" ${graded?'disabled':''} aria-pressed="${picked}">
    <span class="key">${letters[i]}</span><span>${choices[val]}</span>${kind?`<span class="mark">${icon(kind==='wrong'?'close':'check',21)}</span>`:''}</button>`
  }).join('')}</div>${feedback}
  ${btn(graded?(r.index===r.cards.length-1?'See results':'Continue'):'Check answer','advance')}`;
}
function hints(r){
 if(!r||r.done||lookup(here(r).id).essay)return '';
 const done=here(r).graded;
 const keys=here(r).order.map((_,i)=>`<kbd>${letters[i]}</kbd>`).join('');
 return `<div class="hints">${done?'':`<div class="keys">${keys}<span>Select answer</span></div>`}<div class="keys"><kbd>Enter</kbd><span>${done?'Continue':'Check answer'}</span></div></div>`;
}
function metrics(items){
 return `<div class="statsGrid">${items.map(([num,key])=>`<div class="statsItem"><b>${num}</b>${key}</div>`).join('')}</div>`;
}
function result(r){
 const total=r.cards.length,correct=score(r),miss=total-correct,main=page==='practice'?'Another round':page==='tests'?'New test':'Back to review';
 return `<div class="result"><div class="badge">${icon('star',46)}</div><h1>${miss===0?'Perfect score!':page==='tests'?'Test complete!':page==='practice'?'Round complete!':'Review complete!'}</h1>
 <p class="desc">${trackName(state.level)} · ${page==='review'?'Review':topicLabel(r.topic)}</p>
 ${metrics([[`${correct}/${total}`,'Correct'],[Math.round(100*correct/total)+'%','Accuracy'],['+'+10*correct,'XP']])}
 </div><div class="actions">${btn(main,'again')}
 ${correct?btn(icon('practice',21)+'Review correct answers ('+correct+')','explain','quiet'):''}
 ${miss?btn('Retry '+miss+' mistake'+(miss===1?'':'s'),'retry','quiet'):''}</div>`;
}
function testsPage(){
 let p=study(),available=pool().length,choices=[10,20,40].filter(n=>n<=available);
 if(available<40&&!choices.includes(available))choices.push(available);
 if(!choices.includes(size))size=choices[0];
 return `<div class="subhead"><div class="tag">${icon('tests',18)} ${trackName(state.level)}</div></div>
 <h1>Practice test</h1><p class="desc">Choose a length and get a score at the end. You’ll see feedback after each answer.</p>
 <div class="testopts"><div class="field"><div class="name">Number of questions</div>
 ${segment(choices.map(v=>[v,v]),size,'size','','Test length')}</div></div>
 <div class="testnote"><b>${topicLabel(p.topic)}</b><br>${focused()&&p.topic==='all'?`${size-pathwayCount(size)} core · ${pathwayCount(size)} pathway`:size+' multiple-choice questions'} · Untimed</div>
 <p class="mini" style="margin-top:14px">Independent practice questions.${[3,'caia2'].includes(state.level)?' Written responses are outside this practice set.':''}</p>
 ${btn('Start test','start')}
 ${p.history.length?`<h2 class="segmentTitle">Recent tests</h2>${p.history.slice(0,5).map(h=>`<p class="lined desc"><span>${h.date} · ${topicLabel(h.topic)}</span><b>${h.score}/${h.length}</b></p>`).join('')}`:''}`;
}
function reviewPage(){
 const items=reviewIds(reviewView),list=reviewLists[reviewView];
 const tabs=Object.entries(reviewLists).map(([key,{label}])=>[key,`${label} <span>(${reviewIds(key).length})</span>`]);
 return `<div class="lined subhead"><h1>Review</h1><span class="tag">${trackName(state.level)}</span></div>
 ${segment(tabs,reviewView,'reviewType','review-tabs','Review list')}
 ${items.length?`${reviewView==='guessed'?'<p class="mini guess-hint">You got these right but wanted another try. Remove each one when you can explain it.</p>':''}
 ${btn('Practice '+Math.min(items.length,10)+' question'+(items.length>1?'s':''),'reviewAll')}
 <div class="reviewlist">${items.slice().reverse().map(id=>{
 const q=lookup(id),questionButton=btn(`<span class="micro">${topicLabel(q.topic)}</span>${q.q}`,'reviewOne','',id);
 return reviewView==='guessed'?`<div class="guess-row">${questionButton}${tool('close','removeGuess','Remove from Guessed','',18,id)}</div>`:questionButton;
 }).join('')}</div>`:`<div class="empty"><div class="badge">${icon(reviewView==='saved'?'bookmark':'review',38)}</div><h2>${list.empty}</h2>
 <p class="desc">${list.hint}</p>${btn('Go to practice','nav','textlink','practice')}</div>`}`;
}
function render(reset=false){
 const r=session();
 header();side();
 const card=r&&here(r),q=card&&lookup(card.id);
 const content=needsPathway()?pathwayPicker():r?
   (r.done?(r.exam?examResult(r):result(r)):q.essay?essayView(r,card,q):question(r)):
   examActive()?examCover():page==='tests'?testsPage():reviewPage();
 el('workspace').innerHTML=examBar()+content;
 el('hints').innerHTML=hints(r)+(supportsExam()&&(r||!examActive())?`<p class="mini exam-note">${examDisclaimer}</p>`:'');
 save();
 if(reset){window.scrollTo({top:0,behavior:'instant'});el('workspace').focus({preventScroll:true})}
}
function revealAnswer(){
 let box=document.querySelector('.feedback'),action=document.querySelector('[data-act="advance"]');
 if(!box||!action)return;
 let pos=action.getBoundingClientRect();
 const visibleHeight=innerHeight-(device?el('nav').offsetHeight+el('storage-warning').offsetHeight:0);
 if(pos.bottom>visibleHeight-20)window.scrollBy({top:Math.min(pos.bottom-visibleHeight+32,box.getBoundingClientRect().top-16),behavior:'instant'});
}
function toggleIn(list,id,include){
 const i=list.indexOf(id);
 if(i===-1&&include)list.push(id);
 if(i>=0&&!include)list.splice(i,1);
}
function choose(i){
 const r=session();if(!r||r.done)return;
 const c=here(r);if(c.graded||!Number.isInteger(i)||i<0||i>=c.order.length)return;
 c.pick=c.order[i];
 document.querySelectorAll('.answer').forEach((b,j)=>{
   const yes=i===j;
   b.classList.toggle('selected',yes);b.setAttribute('aria-pressed',String(yes));b.querySelector('.mark')?.remove();
   if(yes)b.insertAdjacentHTML('beforeend',`<span class="mark">${icon('check',21)}</span>`);
 });
 play('pick');save();
}
function advance(){
 const r=session();if(!r||r.done)return;
 const p=current(),c=here(r);
 if(lookup(c.id).essay)return;
 if(c.pick===null){
   const box=document.querySelector('.answers');box.classList.remove('shake');void box.offsetWidth;box.classList.add('shake');
   return notice('Choose an answer first.');
 }
 if(!c.graded){
  el('toast').classList.remove('show');
  c.graded=true;
  const yes=c.pick===0;
  p.attempts++;p.correct+=Number(yes);p.seen[c.id]=Date.now();
  state.days[day()]=today()+1;toggleIn(p.missed,c.id,!yes);
  play(yes?'right':'wrong');render();revealAnswer();
  if(today()===state.daily)notice('Daily goal reached!');
 }else{
  if(r.exam)return examAdvance(r);
  if(r.index<r.cards.length-1)r.index++;
  else{
    r.done=true;play('done');
    if(page==='tests'){
       study().history.unshift({score:score(r),length:r.cards.length,topic:r.topic,date:new Date().toLocaleDateString('en',{month:'short',day:'numeric'})});
       study().history=study().history.slice(0,10);
    }
  }
  render(true);
 }
}
function show(title,body,type=''){
 dialog.dataset.type=type;
 dialog.innerHTML=`<div class="dialog-title"><h2 id="dialog-title">${title}</h2><button class="close" aria-label="Close" data-act="close">${icon('close')}</button></div>${body}`;
 if(!dialog.open)dialog.showModal();
 dialog.scrollTop=0;
}
// Read the actual graded cards, including their shuffled letters. The dialog
// has its own position and never advances, grades or replaces a study round.
function answersToExplain(r){
 if(!r)return [];
 return (r.done?r.cards:[here(r)]).filter(correctCard);
}
function showCorrect(index=0,focus=''){
 const r=session(),cards=answersToExplain(r),card=cards[index];
 if(!card)return;
 const q=questionFor(card),letter=letters[card.order.indexOf(0)];
 const marked=current().guessed.includes(card.id);
 const many=cards.length>1,last=index===cards.length-1;
 const number=c=>'Question '+(r.cards.indexOf(c)+1);
 const picker=many?`<div class="pick correct-picker">${icon('practice',18)}
   <select aria-label="Choose a correct answer" data-correct-index>
   ${cards.map((c,i)=>`<option value="${i}" ${i===index?'selected':''}>${number(c)} · ${i+1} of ${cards.length} correct</option>`).join('')}
   </select>${icon('down',18)}</div>`:`<div class="micro">${number(card)} · ${topicLabel(q.topic)}</div>`;
 const guessText=marked?`${icon('check',18)}In Review · Guessed <span>Remove</span>`:`${icon('review',18)}I guessed · Add to Review`;
 const scroll=dialog.scrollTop;
 show(r.done?'Correct answers':'Why it’s correct',`<div class="correct-detail">
  ${picker}
  ${q.group?examCase(q.group):''}<h3 id="explained-prompt" tabindex="-1">${q.q}</h3>
  <div class="correct-choice"><b>${letter}</b><span>${q.choices[0]}</span>${icon('check',20)}</div>
  <div class="lined"><h3>${state.mode} explanation</h3>${btn(flipLabel(),'flip','flip')}</div>
  <p>${explanation(q)}</p>${examComparison(q,0)}
  <button class="guess-toggle" data-act="guess" data-value="${card.id}" aria-pressed="${marked}">${guessText}</button>
  <div class="correct-actions">
   ${index>0?btn('Previous','explain','quiet',index-1):''}
   ${last?btn('Done','close'):btn('Next','explain','action',index+1)}
  </div>
 </div>`,'correct');
 dialog.dataset.index=String(index);
 if(focus){
   dialog.scrollTop=scroll;
   document.querySelector(`#modal [data-act="${focus}"]`)?.focus({preventScroll:true});
 }else{
   el('explained-prompt').focus({preventScroll:true});
 }
}
const explaining=()=>dialog.open&&dialog.dataset.type==='correct';
const externalLink=([name,url])=>`<a href="${url}" target="_blank" rel="noopener noreferrer">${name}</a>`;
function examGuide(id){
 const track=tracks[id],program=programOf(id);
 const questions=pool('all'),concepts=questions.filter(q=>!q.numeric).length;
 const methods=new Set(questions.filter(q=>q.numeric).map(q=>q.family)).size;
 const back=dialog.open&&dialog.dataset.type==='settings';
 const rows=Object.values(track.subjects).map(([name,weight])=>`<tr><td>${name}</td><td>${weight}%</td></tr>`).join('');
 show(trackName(id)+' guide',`<div class="guide">
 <p>${track.intro}</p>
 <section class="testnote"><h3>${fmt(questions.length)} exercises</h3>
 <p>${fmt(concepts)} conceptual questions and ${fmt(questions.length-concepts)} calculation variants from ${methods} templates.</p></section>
 <details open><summary>Finch practice mix</summary>
 <table aria-label="Practice targets"><tbody>${rows}</tbody></table>
 <p class="mini">These percentages guide mixed rounds and tests. Short sets round to whole questions.${program==='CAIA'?' These are Finch’s own allocations across the curriculum.':''}</p></details>
 <p>${track.format}</p>
 <p class="mini">Finch offers independent practice for selected learning outcomes. Check the official materials for full exam coverage.</p>
 ${device?'':`<h3>${track.provider} resources</h3>
 <div class="sources">${guideSources[program].map(externalLink).join('')}</div>`}
 </div>${btn(back?'Back to settings':'Done',back?'settings':'close')}`,'guide');
}
function guide(){
 const level=state.level;
 if(!isCfa(level))return examGuide(level);
 const fromSettings=dialog.open&&dialog.dataset.type==='settings';
 const questions=bank.filter(q=>q.level===level&&(!focused()||!pathKeys.includes(q.topic)||q.topic===pathway()));
 const additions=questions.filter(q=>q.added27);
 const conceptual=additions.filter(q=>!q.numeric).length;
 const templates=new Set(additions.filter(q=>q.numeric).map(q=>q.family)).size;
 const outlines=level<3?[level]:focused()?[pathway()]:pathKeys;
 const summary=[
   '',
   'Practice simulations, AI and financial data, portfolio risk, company forecasts and equity research.',
   'Work through model validation, accounting adjustments, valuation, credit risk and portfolio decisions.',
   'Practice core decisions and apply them to '+(focused()?pathwayLabel():'the three Level III pathways')+'.'
 ][level];
 const rangeRows=Object.entries(blueprint[level]).map(([key,[low,high]])=>{
   const name=key==='path'?(focused()?pathwayLabel():'Chosen pathway'):topics[key];
   return `<tr><td>${name}</td><td>${low}–${high}%</td></tr>`;
 }).join('');
 const link=(href,name)=>`<a target="_blank" rel="noopener noreferrer" href="${href}">${name}</a>`;
 const files='https://www.cfainstitute.org/sites/default/files/';
 show('2027 · '+levelNames[level],`<div class="guide">
 <p>${summary} Ethics cases cover Standards I–VII.</p>
 <section class="testnote"><h3>${fmt(questions.length)} exercises${focused()?' including core':''}</h3>
 <p>This edition adds ${conceptual} conceptual questions and ${fmt(additions.length-conceptual)} calculation variants from ${templates} templates.</p>
 ${!needsPathway()&&page==='practice'?btn('Practice 2027 additions','practice27','smallbtn'):'<span class="mini">Choose 2027 additions under Topic in Practice or Tests.</span>'}</section>
 <details><summary>2027 exam topic weights</summary>
 <table aria-label="2027 exam topic weights"><tbody>${rangeRows}</tbody></table>
 <p class="mini">New mixed rounds use targets within these ranges. Short sets round to whole questions. Topic drills, 2027 additions and review use their own question pools.</p>
 </details>
 <p class="mini">Quick drills are standalone practice. Choose Exam format for ${level===1?'timed pacing targets':level===2?'four-question cases':'item sets and self-assessed written responses'}. Use the official material for full exam preparation.</p>
 ${device?'':`<h3>CFA Institute resources</h3>
 <div class="sources">${outlines.map(key=>link(files+curriculumLinks[key],(topics[key]||levelNames[level])+' outline')).join('')}
 ${link(files+'curriculum-update-2027.pdf','2027 changes')}${link('https://www.cfainstitute.org/standards/professionals/code-ethics-standards','Ethics guidance')}</div>`}
 </div>${btn(fromSettings?'Back to settings':'Done',fromSettings?'settings':'close')}`,'guide');
}
function mobile(){
 const html=settings('mobile-');
 show(settingsLabel(),html+(device?device.privacyButton():'')+btn('Done','close'),'settings');
}
function change(act,val){
 if(act==='program'){
   if(!Object.hasOwn(programs,val))return;
   val=state.lastLevel[val];
   act='level';
 }
 if(act==='level'){
   val=trackIds.find(id=>String(id)===String(val));
   if(val===undefined)return;
 }
 let wasSettings=dialog.open&&dialog.dataset.type==='settings';
 if(dialog.open)dialog.close();
 if(act==='level'){
   state.level=val;
   state.lastLevel[programOf(val)]=val;
 }
 if(act==='pathway'){
    if(state.level!==3||![...pathKeys,'all'].includes(val))return;
    const level=current();
    level.pathway=val;
    if(focused()){
      level.paths??={};
      level.paths[val]??=rounds();
    }
 }
 if(page==='review'&&(act==='level'||act==='pathway'))reviewView=defaultReview();
 if(act==='mode')state.mode=val;
 if(act==='topic'){
    const p=study();
    if(!pool(val).length)return;
    if(activeTopic()===val)return render();
    if(page==='tests'&&p.tests&&!p.tests.done&&p.tests.topic!==val){
     render();return show('Change test topic?',`<p>This ends the open ${trackName(state.level)} test. Your answered questions still count toward the daily goal.</p>${btn('Change topic','changeTest','action',val)+btn('Keep test','close','quiet')}`);
    }
    if(page==='tests')p.tests=null;
    p.topic=val;
 }
 render(act!=='mode');
 if(wasSettings&&!needsPathway())mobile();
 else if(act==='mode')revealAnswer();
}
function showStats(){
 let p=current();
 const refs=isCfa(state.level)?[
    ['CFA Institute exam guide','https://www.cfainstitute.org/programs/cfa-program/candidate-resources/level-'+['','i','ii','iii'][state.level]+'-exam'],
    ['Ethics standards','https://www.cfainstitute.org/standards/professionals/code-ethics-standards']
 ]:guideSources[programOf(state.level)];
 const repo='https://github.com/zhiqi-mathias/Finch-CFA-Practice';
 const revision=document.querySelector('meta[name="finch-revision"]')?.content;
 const ref=/^[0-9a-f]{40}$/.test(revision)?revision:'refs/heads/main';
 const hosted=document.querySelector('meta[name="finch-source"]')?.content==='bundled';
 const download=hosted?'finch-source.zip':repo+'/archive/'+ref+'.zip';
 show('Your progress',`<div class="goal">${goal()}</div>
 <div class="lined"><h3>All exams</h3><strong>${fmt(xp())} XP</strong></div>
 <p>${streak()}-day streak. Answer a question each day to keep it going. Each correct answer earns 10 XP.</p>
 <h3>${trackName(state.level)}</h3>${metrics([[fmt(p.attempts),'Attempts'],[fmt(p.correct),'Correct'],[p.attempts?Math.round(100*p.correct/p.attempts)+'%':'—','Accuracy']])}
 ${device?device.privacyButton():`<p class="mini">Progress is stored in this browser. Finch is an independent study tool with original questions and numerical variants.</p>
 <p class="mini">${refs.map(externalLink).join(' · ')}</p>
 <p class="mini"><a href="${repo}" target="_blank" rel="noopener noreferrer">GitHub</a> · <a href="${download}">Download Finch source (ZIP)</a> · MIT license</p>`}
 ${btn('Reset progress','reset','quiet')}`,'stats');
}
function saveDaily(){
 const input=el('target');if(!input.reportValidity())return;
 state.daily=input.valueAsNumber;dialog.close();render();notice('Daily goal updated');
}
async function resetProgress(){
 const next=defaults();
 if(device){
   // Keep the current profile intact until the native atomic write succeeds.
   dialog.dataset.type='resetting';
   for(const button of dialog.querySelectorAll('button'))button.disabled=true;
   if(!await device.write(JSON.stringify(next))){
     return show('Couldn’t reset progress',`<p>Your current progress is still here. Check available storage and try again.</p>
       ${btn('Keep my progress','close')}${btn('Try reset again','confirmReset','quiet')}`,'reset');
   }
 }
 dialog.close();
 state=next;page=state.tab;reviewView='missed';size=20;
 persistent=true;updateAppearance();render(true);
 notice(persistent?'Progress reset.':'Reset for this visit only. Browser storage is unavailable.');
}
function run(act,val){
 if(act.startsWith('exam')||act.startsWith('essay'))return examRun(act,val);
 const p=study();
 switch(act){
 case 'nav':
   if(page===val)return render(true);
   page=val;
   if(page==='review')reviewView=defaultReview();
   render(true);return;
 case 'sound':state.sound=!state.sound;play('on');header();save();notice(state.sound?'Sound on':'Sound off');return;
 case 'toggleTheme':return run('theme',nightMode()?'light':'dark');
 case 'theme':
   if(!validAppearance(val))return;
   state.theme=val;updateAppearance();save();return;
 case 'stats':return showStats();
 case 'privacy':return device?.privacy();
 case 'calculator':return device?.calculator();
 case 'reset':
   return show('Reset all progress?',`<p>This permanently clears scores, streak, open rounds, bookmarks, guesses, mistakes and settings for every exam and pathway ${device?'on this device':'in this browser'}.</p>
    ${btn('Keep my progress','close')}${btn('Reset all progress','confirmReset','quiet')}`,'reset');
 case 'confirmReset':
   if(!dialog.open||dialog.dataset.type!=='reset')return;
   return resetProgress();
 case 'guide':return guide();
 case 'practice27':study().examOn=false;return change('topic','new27');
 case 'settings':return mobile();
 case 'edit':
    return show('Daily goal',`<p>How many questions do you want to answer each day?</p><form id="goalform"><label for="target" class="name">Questions per day</label><input id="target" type="number" required min="1" max="500" step="1" value="${state.daily}" inputmode="numeric"><button type="submit" class="action">Save goal</button></form>`);
 case 'close':dialog.close();revealAnswer();return;
 case 'modes':{
   const fromSettings=dialog.dataset.type==='settings'&&dialog.open;
   return show('Explanations',`<h3>Standard</h3><p>See the reasoning, relevant rule or formula, and calculation.</p><h3>Simple</h3><p>Get a shorter explanation in plain language.</p><p>After a correct answer, choose <strong>Show explanation</strong>. If you guessed, save the question to review later. You can also revisit correct answers from the results screen.</p>${btn('Got it',fromSettings?'settings':'close')}`);
 }
 case 'program':case 'level':case 'pathway':case 'mode':return change(act,val);
 case 'changeTest':dialog.close();p.tests=null;p.topic=val;break;
 case 'explain':return showCorrect(Number(val??0));
 case 'flip':{
   const next=state.mode==='Simple'?'Standard':'Simple';
   if(!explaining())return change('mode',next);
   state.mode=next;side();save();
   return showCorrect(Number(dialog.dataset.index),'flip');
 }
 case 'guess':{
   if(!explaining())return;
   const index=Number(dialog.dataset.index),card=answersToExplain(session())[index];
   if(!card||card.id!==val)return;
   const list=current().guessed;
   toggleIn(list,val,!list.includes(val));save();
   return showCorrect(index,'guess');
 }
 case 'removeGuess':
   if(page!=='review'||reviewView!=='guessed'||p.review||!reviewIds('guessed').includes(val))return;
   toggleIn(current().guessed,val,false);
   render();return notice('Removed from Guessed');
 case 'bookmark':{
   const id=here(session()).id,add=!current().saved.includes(id);
   toggleIn(current().saved,id,add);save();
   document.querySelector('[data-act="bookmark"]').outerHTML=tool('bookmark','bookmark',add?'Remove bookmark':'Bookmark question',add?'saved':'',23);
   return notice(add?'Saved to Review':'Bookmark removed');
 }
 case 'pick':return choose(Number(val));
 case 'advance':return advance();
 case 'size':size=Number(val);return render();
 case 'start':if(needsPathway())return;p.tests=makeRound(draw(size,p.topic,false),'Question',p.topic);break;
 case 'exit':
   if(page==='tests')return show('End this test?',`<p>Your answers count toward your goal. Only completed tests get a final score.</p>${btn('Resume test','close')}${btn('End test','stop','quiet')}`);
   p.review=null;break;
 case 'stop':dialog.close();p.tests=null;break;
 case 'again':
   if(page==='practice')delete p.practice[p.topic];else p[page]=null;
   break;
 case 'reviewType':
   if(!Object.hasOwn(reviewLists,val))return;
   reviewView=val;return render();
 case 'reviewOne':case 'reviewAll':{
   const items=reviewIds(reviewView);
   if(!items.length||(act==='reviewOne'&&!items.includes(val)))return;
   p.review=makeRound(act==='reviewOne'?[val]:shuffle(items).slice(0,10),'Question','all');
   p.review.list=reviewView;break;
 }
 case 'retry':{
   const r=session(),ids=r.cards.filter(c=>c.pick!==0).map(c=>c.id);
   page='review';reviewView='missed';p.review=makeRound(ids,'Question',r.topic);
   p.review.list=reviewView;break;
 }
 default:return;
 }
 render(true);
}
document.addEventListener('click',e=>{
 const button=e.target.closest('button[data-act]');
 if(!button||button.disabled)return;
 run(button.dataset.act,button.dataset.value);
});
dialog.addEventListener('cancel',e=>{if(dialog.dataset.type==='resetting')e.preventDefault()});
dialog.addEventListener('click',e=>{
 if(e.target!==dialog||dialog.dataset.type==='resetting')return;
 const b=dialog.getBoundingClientRect();
 if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dialog.close();
});
document.addEventListener('input',e=>examInput(e.target));
document.addEventListener('submit',e=>{if(e.target.id==='goalform'){e.preventDefault();saveDaily()}});
document.addEventListener('change',e=>{
 if(e.target.matches('[data-correct-index]')&&explaining())showCorrect(Number(e.target.value));
 if(e.target.matches('[data-topic]'))change('topic',e.target.value);
 if(e.target.matches('[data-pathway]'))change('pathway',e.target.value);
});
document.addEventListener('keydown',e=>{
 if(e.metaKey||e.ctrlKey||e.altKey||e.repeat||dialog.open||e.target.matches('select,input,textarea'))return;
 const c=session();if(!c||c.done||lookup(here(c).id).essay)return;
 const letter=letters.indexOf(e.key.toUpperCase());
 if(letter>=0&&letter<here(c).order.length&&e.key.length===1){e.preventDefault();el('workspace').focus({preventScroll:true});choose(letter);return}
 if(e.key==='Enter'){
   const target=document.activeElement?.dataset.act;
   if(target&&target!=='advance'&&target!=='pick')return;
   if(target==='pick'&&here(c).pick!==here(c).order[Number(document.activeElement.dataset.value)])return;
   e.preventDefault();advance();
 }
});
let lastDay=day();
document.addEventListener('visibilitychange',()=>{
 if(document.hidden||day()===lastDay)return;
 lastDay=day();header();el('goal').innerHTML=goal();
 if(dialog.open&&dialog.dataset.type==='stats'){
   const scroll=dialog.scrollTop;
   showStats();dialog.scrollTop=scroll;
 }
});
el('brand').innerHTML=logo+'Finch';
document.querySelector('[rel=icon]').href='data:image/svg+xml,'+encodeURIComponent(logo.replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" '));
render();
