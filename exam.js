'use strict';
// The release compiler emits only normalized, independently approved records.
// Preserve the official display order alongside Finch's internal correct-first key.
const examHTML=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const examLevel={L1:1,L2:2,L3:3,CR:3,F1:'frm1',F2:'frm2'};
const examCards=new Map(),examCases=new Map();
const lookup=id=>examCards.get(id)||byID.get(id);
// Retired cases remain available for history, saved work and open sessions.
// Only the active pool may be used to start a fresh exam.
for(const item of [...examArchive,...examBank]){
  if(examCases.has(item.id))throw Error('Duplicate exam ID');
  const {kind,topic,data,id}=item,level=examLevel[kind];
  const display=text=>examHTML(kind.startsWith('F')?text:text.replace(/\b([A-Z]{3})-(?=\d)/g,'-$1'));
  item.level=level;
  item.ids=[];
  examCases.set(id,item);
  if(kind==='CR'){
    item.ids.push(id);
    examCards.set(id,{level,topic,id,group:item,essay:true,choices:[],q:'Written response · '+topicName(level,topic)});
    continue;
  }
  for(const [i,q] of (data.questions||[data]).entries()){
    const cid=id+'_'+i,vals=Object.values(q.options).map(display),answer='ABCD'.indexOf(q.answer);
    const choices=[vals[answer],...vals.filter((_,i)=>i!==answer)];
    const simple=display(q.explanation);
    const work=q.is_calculation?Object.entries(q.options).map(([key,value])=>({
      value:display(value),formula:examHTML(q.calc_expressions[key]).replaceAll('**','^').replaceAll('*',' × ').replaceAll('/',' ÷ '),right:key===q.answer
    })):null;
    const detail=q.is_calculation?' '+examHTML(q.calc_expressions[q.answer])+' ≈ '+choices[0]+'.':'';
    examCards.set(cid,{id:cid,level,topic,family:id,group:item,index:i,q:display(q.stem),choices,work,
      fixed:vals.map(v=>choices.indexOf(v)),numeric:q.is_calculation,simple,
      full:simple+detail+' '+display(q.distractor_rationale)});
    item.ids.push(cid);
  }
}
function examComparison(q,pick){
  if(!q.work||state.mode==='Simple')return '';
  const chosen=q.choices[pick];
  const rows=q.work.map(row=>{
    const label=row.right?'Correct':row.value===chosen?'Your choice':'Other choice';
    return '<li class="'+(row.right?'calc-right':row.value===chosen?'calc-pick':'')+'"><span>'+label+'</span> '+
      '<b>'+row.value+'</b><code>'+row.formula+'</code></li>';
  }).join('');
  return '<details class="calc-compare"><summary>Compare calculations</summary><ul>'+rows+'</ul></details>';
}
const examDisclaimer='Independent original practice. Finch is not affiliated with, authorized by or endorsed by CFA Institute or the Global Association of Risk Professionals (GARP).';
const supportsExam=()=>isCfa(state.level)||programOf(state.level)==='FRM';
const examActive=()=>supportsExam()&&!needsPathway()&&page!=='review'&&study().examOn===true;
const examCapacity=items=>{
  if(state.level===3){
    if(!focused())return false;
    return ['L3','CR'].every(k=>{
      const groups=items.filter(r=>r.kind===k);
      return groups.filter(r=>r.topic===pathway()).length>=(k==='CR'?4:3)&&
        groups.filter(r=>!pathKeys.includes(r.topic)).length>=(k==='CR'?7:8);
    });
  }
  return items.length>=({1:180,2:22,frm1:100,frm2:80})[state.level];
};
const examSlot=()=>page==='tests'?'examTest':'examPractice';
const examPool=()=>examBank.filter(r=>r.level===state.level&&allowed(r.topic));
const examSelect=p=>p.prompt.match(/^\(([^\n]+)\)$/m)?.[1].split(', ')||[];
const examRight=p=>examSelect(p).find(x=>p.rubric_items[0].criterion==='Select '+x);
const examNewCard=q=>q.essay?
    {id:q.id,order:[],graded:false,pick:null,locked:false,choice:'',draft:['','',''],ticks:[]}:
    {id:q.id,order:q.fixed,pick:null,graded:false};
function examPoints(c){
  const q=lookup(c.id);
  if(!q.essay)return correctCard(c)?(q.group?.data.questions?3:1):0;
  let points=0;
  q.group.data.parts.forEach((part,i)=>{
    const select=examSelect(part);
    if(select.length&&c.choice!==examRight(part))return;
    part.rubric_items.forEach((r,j)=>{
      if((j===0&&select.length)||c.ticks.includes(i+'-'+j))points+=r.points;
    });
  });
  return points;
}
function restoreExam(src,dest,level,allowed){
  if(src.examOn===true)dest.examOn=true;
  if(level===3)dest.rotation=Object.fromEntries(['L3','CR'].map(k=>[k,[0,1,2].includes(src.rotation?.[k])?src.rotation[k]:0]));
  for(const slot of ['examPractice','examTest']){
    const r=src[slot];
    if(!r?.exam||!Array.isArray(r.cards)||!r.cards.length||r.cards.length>180||
       !Number.isInteger(r.index)||r.index<0||r.index>=r.cards.length||
       typeof r.done!=='boolean'||(r.done&&r.index!==r.cards.length-1))continue;
    const cards=[],seen=new Set();
    for(const a of r.cards){
      const q=examCards.get(a?.id);
      if(!q||q.level!==level||!allowed(q.topic)||seen.has(a.id)||typeof a.graded!=='boolean'||
        (cards.length<r.index||r.done)&&!a.graded||cards.length>r.index&&a.graded)break;
      const c=examNewCard(q);
      if(q.essay){
        if(!Array.isArray(a.draft)||a.draft.length!==3||!a.draft.every(t=>typeof t==='string'&&t.length<=3000)||
           !Array.isArray(a.ticks)||a.graded&&!a.locked)break;
        c.draft=a.draft;c.locked=a.locked===true;
        c.ticks=a.ticks.filter(v=>typeof v==='string'&&/^[0-2]-\d$/.test(v)).slice(0,20);
        if(examSelect(q.group.data.parts[0]).includes(a.choice))c.choice=a.choice;
      }else{
        if((a.pick!==null&&!q.fixed.includes(a.pick))||a.graded&&a.pick===null)break;
        c.pick=a.pick;
      }
      c.graded=a.graded;
      cards.push(c);seen.add(c.id);
    }
    if(cards.length===r.cards.length)dest[slot]={exam:true,title:'Question',topic:'all',index:r.index,done:r.done,cards};
  }
}
function examBar(){
  if(!supportsExam()||needsPathway()||page==='review')return '';
  return segment([['drill','Quick drills'],['exam','Exam format']],examActive()?'exam':'drill','examMode','exam-selector','Practice format');
}
function examCase(item,open=false){
  if(!item.data.vignette)return '';
  const blocks=item.data.vignette.split(/\n\n+/).map(b=>{
    const lines=b.split('\n'),label=lines.filter(l=>!l.startsWith('|')).join(' ');
    const rows=lines.filter(l=>l.startsWith('|')).map(l=>l.slice(1,-1).split('|').map(v=>examHTML(v.trim())));
    const heading=label?'<p>'+examHTML(label)+'</p>':'';
    if(!rows.length)return heading;
    return heading+'<div class="exam-scroll" tabindex="0"><table>'+rows.map((r,i)=>i===1?'':'<tr>'+r.map(v=>i?'<td>'+v+'</td>':'<th scope="col">'+v+'</th>').join('')+'</tr>').join('')+'</table></div>';
  }).join('');
  return '<details class="exam-case" '+(open?'open':'')+'><summary>Case and exhibits · 12 points</summary>'+blocks+'</details>';
}
function examHeader(q){
  if(!q.group)return '';
  const item=q.group;
  return '<div class="exam-caption">'+(examArchive.includes(item)?'Earlier edition · ':'')+(item.kind==='CR'?'Written response':item.data.questions?'Item set · '+(q.index+1)+' of 4':'Single question')+
    ' · '+item.tier+' · '+(item.data.vignette?'12 min per case':({L1:90,F1:144,F2:180})[item.kind]+' sec target')+'</div>'+examCase(item,q.essay||q.index===0);
}
function examCover(){
  const items=examPool(),level=state.level,testing=page==='tests',caseMode=level===2||level===3;
  const counts=kind=>items.filter(item=>item.kind===kind).length;
  const summary=level===3?counts('L3')+' item sets and '+counts('CR')+' written cases':items.length+(caseMode?' item sets':' questions');
  const choice=(kind,desc,hint)=>btn('<span><b>'+desc+'</b><small>'+hint+'</small></span>'+icon('practice',22),'examStart','answer exam-launch',kind);
  const n=testing?20:10;
  let options='';
  if(!caseMode){
    options=choice('single',n+' questions',level===1?'3 choices · 90 seconds per question':'4 choices · '+(level==='frm1'?144:180)+' seconds per question');
  }else if(level===2){
    options=choice('sets',testing?'3 item sets':'1 item set','4 independent questions per case · 12 minutes each');
  }else{
    options=choice('sets',testing?'3 item sets':'1 item set','4 questions per case · 3 points each')+
        choice('written',testing?'3 written responses':'Written response','3 parts · 12 points · self-mark with the rubric')+
        choice('mixed','Mixed session','3 item sets and 3 written cases · 12 minutes each');
  }
  if(testing&&examCapacity(items)){
    options+=choice('paper','Full-length practice',({1:'180 questions · 270 min',2:'22 cases · 264 min',3:'11 item sets + 11 written cases · 264 min',frm1:'100 questions · 240 min',frm2:'80 questions · 240 min'})[level]);
  }
  return '<div class="exam-caption">'+trackName(level)+(level===3?' · '+pathwayLabel():'')+'</div><h1>Exam format</h1>'+
    '<p class="desc">'+summary+' available. Times are pacing guides. Your work stays on this device.</p>'+
    '<div class="answers">'+options+'</div><p class="mini exam-note">'+examDisclaimer+(device?'':'<br>Finch Web 1.2.0 · Question bank '+(examBank.every(r=>r.revision===12)?'1.2':'1.1'))+'</p>';
}
function examDraw(kind){
  const testing=page==='tests',level=state.level,p=study();
  const age=item=>Math.max(0,...item.ids.map(id=>current().seen[id]||0));
  const items=shuffle(examPool()).sort((a,b)=>age(a)-age(b));
  const full=kind==='paper';
  if(full&&(!testing||!examCapacity(items)))return [];
  let selected=[];
  if(level===1||!isCfa(level)){
    if(full){
      const n={1:180,frm1:100,frm2:80}[level];
      if(items.length!==n)return [];
      return items.map(item=>item.ids[0]);
    }
    const n=testing?20:10, calc=level===1?n*.4:level==='frm1'?Math.round(n*.55):n*.4;
    const tierCount={Easy:n/5,Standard:n*.6,Hard:n/5};
    const targets=new Map(samplingTargets(level).map(([k,w])=>[k,n*w/100]));
    // Select an exact calculation count within each difficulty band. Reserve
    // enough room for concepts when a band has few non-numeric candidates.
    const buckets=shuffle(Object.keys(tierCount)).map(tier=>{
      const group=items.filter(x=>x.tier===tier),count=tierCount[tier];
      return {group,count,low:Math.max(0,count-group.filter(x=>!x.types[0]).length),high:Math.min(count,group.filter(x=>x.types[0]).length)};
    });
    let left=calc;
    for(const [i,b] of buckets.entries()){
      const rest=buckets.slice(i+1);
      const min=Math.max(b.low,left-rest.reduce((s,v)=>s+v.high,0));
      const max=Math.min(b.high,left-rest.reduce((s,v)=>s+v.low,0));
      if(min>max)return [];
      const num=Math.max(min,Math.min(max,Math.round(b.count*calc/n)));
      left-=num;
      for(let j=0;j<b.count;j++){
        const rank=x=>targets.get(x.topic)+(age(x)===0?5:0);
        const pick=b.group.filter(x=>x.types[0]===(j<num)&&!selected.includes(x)).sort((a,b)=>rank(b)-rank(a))[0];
        if(!pick)return [];
        selected.push(pick);targets.set(pick.topic,targets.get(pick.topic)-1);
      }
    }
    selected=shuffle(selected);
  }else if(level===2){
    selected=items.slice(0,full?22:testing?3:1);
  }else if(full){
    const usage=ids=>ids.reduce((sum,id)=>sum+age(examCases.get(id)),0);
    const form=shuffle(examForms[pathway()]).sort((a,b)=>usage(a)-usage(b))[0];
    const mc=shuffle(form.slice(0,11)),cr=shuffle(form.slice(11));
    return [...shuffle([...mc.slice(0,6),...cr.slice(0,5)]),...shuffle([...mc.slice(6),...cr.slice(5)])].flatMap(id=>examCases.get(id).ids);
  }else{
    const group=kind==='written'?'CR':'L3';
    const size=kind==='mixed'?6:testing?3:1;
    const wants=kind==='mixed'?shuffle(['CR','L3','CR','L3','CR','L3']):Array(size).fill(group);
    // In a six-case paper reserve one of each format for the chosen pathway.
    for(const k of new Set(wants)){
      const n=wants.filter(t=>t===k).length,subset=items.filter(item=>item.kind===k);
      const offset=p.rotation?.[k]||0;
      const target=n===1?(offset===2?1:0):1;
      const paths=subset.filter(x=>pathKeys.includes(x.topic)),core=subset.filter(x=>!pathKeys.includes(x.topic));
      const chosen=[...paths.slice(0,target),...core.slice(0,n-target)];
      if(chosen.length!==n)return [];
      selected.push(...chosen);
    }
    selected=shuffle(selected);
  }
  return selected.flatMap(item=>item.ids);
}
function essayView(r,c,q,summary=false){
  const parts=q.group.data.parts,selected=c.choice,locked=c.locked;
  const body=parts.map((p,i)=>{
    const opts=examSelect(p),wrong=opts.length&&selected!==examRight(p);
    const prompt=examHTML(p.prompt).replace(/\*\*(\w+)\*\*/g,'<strong>$1</strong>').replace(/\*([^*]+)\*/g,'<em>$1</em>');
    const selection=opts.length?(locked?'<p>Your choice · '+examHTML(selected)+'</p>':segment(opts.map(x=>[examHTML(x),examHTML(x)]),selected,'essayChoice','exam-choice','Select a proposal')):'';
    const rubric=locked?'<h3>Guideline answer</h3><ul>'+p.guideline_answer.split('\n').map(t=>'<li>'+examHTML(t.slice(2))+'</li>').join('')+'</ul>'+
      (wrong?'<p class="exam-error">Incorrect choice. No justification credit for this part.</p>':'')+
      p.rubric_items.map((v,j)=>{
        const key=i+'-'+j,auto=opts.length&&j===0;
        return '<label class="exam-check"><input type="checkbox" data-tick="'+key+'" '+(auto||wrong||c.graded?'disabled ':'')+(!wrong&&(auto||c.ticks.includes(key))?'checked':'')+'><span>'+examHTML(v.criterion)+' <b>+'+v.points+'</b></span></label>';
      }).join(''):'';
    return '<section class="exam-part"><h2>Part '+p.part_id+' · '+p.points+' points</h2><p class="exam-prompt">'+prompt+'</p>'+selection+
      '<textarea data-draft="'+i+'" aria-label="Part '+p.part_id+' response" maxlength="3000" rows="4" placeholder="Type your answer in English" '+(locked?'readonly':'')+'>'+examHTML(c.draft[i])+'</textarea>'+rubric+'</section>';
  }).join('');
  return '<div class="lined"><b>'+topicLabel(q.topic)+'</b>'+(device?device.calcButton():'')+btn('End session','examExit','smallbtn')+'</div>'+examHeader(q)+
    (locked?'<p class="desc">Self-assessment · Check each point you earned. The selection is marked for you.</p>':'')+body+
    (locked?'<h2'+(summary?'':' id="exam-score"')+'>'+examPoints(c)+' / 12 points</h2>':'')+
    btn(c.graded?'Continue':locked?'Save self-assessment':'Submit and see rubric','essaySubmit');
}
function examResult(r){
  const total=r.cards.reduce((n,c)=>n+(lookup(c.id).essay?12:lookup(c.id).group.data.questions?3:1),0);
  const pts=r.cards.reduce((n,c)=>n+examPoints(c),0);
  const written=r.cards.filter(c=>lookup(c.id).essay);
  return '<div class="result"><h1>Session complete</h1>'+metrics([[pts+'/'+total,'Points'],[Math.round(100*pts/total)+'%','Score']])+'</div>'+
    (written.length?'<p class="mini">Written scores include your self-assessment.</p>':'')+
    written.map(c=>'<details class="exam-case"><summary>'+topicLabel(lookup(c.id).topic)+' · '+examPoints(c)+'/12</summary>'+essayView(r,c,lookup(c.id),true).replace(/<button[\s\S]*?<\/button>/g,'')+'</details>').join('')+
    (score(r)?btn('Review correct answers ('+score(r)+')','explain','quiet'):'')+
    btn('Choose another session','examNew');
}
function examAdvance(r){
  if(r.index+1<r.cards.length)r.index++;
  else{r.done=true;play('done')}
  render(true);
}
function examRun(act,val){
  if(!supportsExam()||needsPathway()||page==='review')return;
  const p=study(),slot=examSlot();
  if(act==='examMode'){p.examOn=val==='exam';return render(true)}
  if(!examActive())return;
  const r=p[slot],c=here(r);
  if(act==='examStart'&&!r){
    const ids=examDraw(val);
    if(!ids.length)return notice('No complete session available for this selection.');
    if(state.level===3&&page==='practice'&&val!=='mixed'){
      const k=val==='written'?'CR':'L3';
      p.rotation??={};p.rotation[k]=((p.rotation[k]||0)+1)%3;
    }
    p[slot]={exam:true,topic:'all',title:'Question',cards:ids.map(id=>examNewCard(lookup(id))),index:0,done:false};
    return render(true);
  }
  if(!r)return;
  if(act==='examExit')return show('End session?', '<p>Saved scores and review items stay on this device. Unsubmitted work in this session will be cleared.</p>'+btn('Keep working','close')+btn('End session','examNew','quiet'),'examExit');
  if(act==='examNew'&&(r.done||dialog.dataset.type==='examExit'&&dialog.open)){
    dialog.close();delete p[slot];return render(true);
  }
  if(r.done||!lookup(c.id).essay)return;
  const opts=examSelect(lookup(c.id).group.data.parts[0]);
  if(act==='essayChoice'&&!c.locked&&opts.includes(val)){c.choice=val;return render()}
  if(act!=='essaySubmit')return;
  if(c.graded)return examAdvance(r);
  if(!c.locked){
    if(!opts.includes(c.choice)||c.draft.some(s=>!s.trim()))return notice('Choose an option and answer all three parts first.');
    c.locked=true;
  }else{
    c.graded=true;current().seen[c.id]=Date.now();
    state.days[day()]=today()+3;
    return examAdvance(r);
  }
  render(true);
}
function examInput(target){
  if(!examActive())return;
  const c=here(study()[examSlot()]);
  if(!c||c.graded||!lookup(c.id).essay)return;
  if(!c.locked&&/^[012]$/.test(target.dataset?.draft)){
    c.draft[Number(target.dataset.draft)]=target.value.slice(0,3000);save();
  }else if(c.locked&&target.dataset?.tick){
    toggleIn(c.ticks,target.dataset.tick,target.checked);
    el('exam-score').textContent=examPoints(c)+' / 12 points';save();
  }
}
