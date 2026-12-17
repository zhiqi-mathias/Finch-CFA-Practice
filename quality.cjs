const { test } = require('node:test');
const assert = require('node:assert/strict');

// Independent calculations use the numbers a learner actually sees.
// Include assumptions that matter to the scenario, beyond the arithmetic.
const calculate = {
  'future-value': (p,n,r)=>p*(1+r/100)**n,
  'present-value': (f,n,r)=>f/(1+r/100)**n,
  'cumulative-return': (x,y)=>(100+x)*(100-y)/100-100,
  'expected-return': (x,p,y)=>p/100*(x+y)-y,
  fisher: (r,i)=>100*(r-i)/(100+i),
  elasticity: (p,q)=>q/p,
  'current-ratio': (a,_,l)=>a/l,
  'gross-margin': (r,c)=>100*(1-c/r),
  depreciation: (p,s,n)=>(p-s)/n,
  'after-tax-debt': (i,t)=>i*(1-t/100),
  'cash-cycle': (i,r,p)=>i+r-p,
  'trailing-pe': (p,e)=>p/e,
  'holding-period-return': (p,s,d)=>(s+d-p)*100/p,
  'current-yield': (_,c,p)=>100*c/p,
  'zero-price': (f,n,y)=>f/(1+y/100)**n,
  'call-profit': (k,c,s)=>Math.max(s-k,0)-c,
  'put-payoff': (_,k,s)=>Math.max(0,k-s),
  'direct-capitalization': (noi,r)=>100*noi/r,
  capm: (beta,rf,p)=>rf+beta*p,
  sharpe: (r,v,rf)=>(r-rf)/v,
  gordon: (d,g,r)=>{ assert.ok(r>g); return 100*d/(r-g); },
  'residual-income': (b,e,r)=>e-b*r/100,
  fcff: (e,d,c,w,t)=>e*(1-t/100)+d-c-w,
  'associate-balance': (p,v,e,d)=>v+p*(e-d)/100,
  goodwill: (p,stake,a)=>p-stake*a/100,
  'slope-test': (b,se,h)=>(b-h)/se,
  'r-squared': (t,r)=>100*(1-r/t),
  'covered-forward': (s,h,f)=>s*(100+h)/(100+f),
  'buyer-gain': (v,p,s)=>v+s-p,
  wacc: (e,d,r,i,t)=>(e*r+d*i*(1-t/100))/(e+d),
  'callable-effective-duration': (p,call,down,fall,up,rise)=>{
    assert.ok(fall>0 && rise===fall, 'Use matching positive curve shifts');
    assert.ok(up>0 && up<p && p<down && down<call, 'Check the stated near-call price scenario');
    assert.ok(down-p<p-up, 'This near-call scenario assumes negative convexity');
    return (down-up)*10000/(p*(fall+rise));
  },
  'expected-loss': (e,p,r)=>e*p/100*(1-r/100),
  'spot-forward': (a,b)=>(100+b)**2/(100+a)-100,
  'forward-value': (k,f,r)=>(f-k)/(1+r/100),
  'put-parity': (s,k,c,r)=>c+k/(1+r/100)-s,
  'reit-nav': (p,a,l)=>p+a-l,
  'fundamental-law': (ic,tc,n)=>ic*tc*Math.sqrt(n),
  'drift-weight': (w,x,y)=>100*w*(100+x)/(w*(100+x)+(100-w)*(100+y)),
  'endowment-return': (s,g,i)=>s+(100+g)*(100+i)/100-100,
  'pension-surplus': (a,l,r,g)=>a*(1+r/100)-l*(1+g/100),
  'liquidity-shortfall': (v,w,c)=>v*(w-c)/100,
  'implementation-shortfall': (p,d,c)=>10000*(p+c/100-d)/d,
  'information-ratio': (p,b,t)=>(p-b)/t,
  'allocation-effect': (w,v,s,b)=>(w-v)*(s-b),
  drawdown: (peak,trough)=>100*(1-trough/peak),
  'beta-hedge': (v,b,t,f,c)=>v*1e6*(b-t)/(f*c),
  'home-return': (x,y)=>(100+x)*(100-y)/100-100,
  'bpv-hedge': (x,y,b)=>(x-y)/b,
  'duration-convexity': (d,c,bp)=>100*(-d*bp/1e4+c*(bp/1e4)**2/2),
  'spread-loss': (b,d)=>b*d,
  tvpi: (p,d,v)=>(v+d)/p,
  'buyout-equity': (e,m,d)=>Math.max(0,e*m-d),
  'sale-proceeds': (v,b,t)=>v-(v-b)*t/100,
  'withdrawal-rate': (s,p,v)=>100*(s-p)/v,
  'minimum-variance-weight': (x,y)=>100/(1+(x/y)**2),
  'volatility': (w,x,y,r)=>Math.sqrt((w*x)**2+((100-w)*y)**2+2*r*w*x*(100-w)*y)/100,
  'regression-prediction': (a,b,x)=>a+b*x,
  'bayes': (x,y,s,f)=>100/(1+(y*f)/(x*s)),
  'index-return': (w,x,y)=>y+(x-y)*w/100,
  'cross-rate': (x,y)=>x*y,
  'probability-weighted-value': (x,y,p)=>y+(x-y)*p/100,
  'preferred-perpetuity': (d,r)=>100*d/r,
  'two-factor': (rf,p,q,b,d)=>rf+p*b+q*d,
  'operating-profit': (x,g,m)=>x*m/100*(1+g/100),
  'gordon-from-current-dividend': (d,g,r)=>d*(1+g/100)/((r-g)/100),
  'call-parity': (s,p,pv)=>p+s-pv,
  'ar-mean': (_,a,b)=>a/(1-b),
  'cet1': (x,_,a,b)=>100*x/(a+b),
  'fcfe': (x,i,t,d)=>x+d-i+i*t/100,
  'parametric-var': (m,s,k)=>k*s-m,
  'selection-effect': (w,x,y)=>w*(x-y),
  'hedge-fraction': (x,y,z)=>100*(y+z)/x,
  'active-share': (a,b,c,d)=>{
    assert.ok(Math.min(a,b,c,d)>0 && a+b===c+d && a+b<=100, 'Check active weights');
    return (a+b+c+d)/2;
  },
  'dpi': (x,y)=>y/x,
  'gift-inflation': (t,x,r)=>x*(1+r/100)**t
};

function groups(items,key){
  const result=new Map();
  for(const item of items){
    const k=key(item);
    if(!result.has(k))result.set(k,[]);
    result.get(k).push(item);
  }
  return result;
}
const normalize=text=>text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const tokens=text=>new Set(normalize(text).split(' ').filter(w=>w.length>2 &&
  !/^(the|this|that|what|which|and|for|how|from|with|are|has|its|most|does|should|when|will|than|have|under|other|all|one|would|[0-9]+)$/.test(w)));
function similar(a,b){
  let overlap=0;
  for(const word of a)if(b.has(word))overlap++;
  return overlap>=5 && 2*overlap/(a.size+b.size)>=0.70;
}
function checkObjectives(questions,objectives){
  const examples=[];
  const used=new Map();
  for(const [family,items] of groups(questions,q=>q.family)){
    const q=items[0],name=objectives.get(family);
    assert.ok(name,'Missing objective for '+family);
    const other=used.get(name);
    assert.ok(!other,`Repeated task ${name} in ${other} and ${family}. Group variants under one family.`);
    used.set(name,family);
    const stem=normalize(q.q.replace(/\d+(?:[,.]\d+)*/g,' N '));
    const prompt=tokens(q.q),body=tokens([q.q,q.choices[0],q.full,q.simple].join(' '));
    for(const prev of examples){
      if(prev.numeric!==q.numeric)continue;
      assert.ok(stem!==prev.stem&&!similar(prompt,prev.prompt)&&!similar(body,prev.body),
        `Review possible duplicate ${family} and ${prev.family} in Level ${q.level}`);
    }
    examples.push({family,stem,prompt,body,numeric:q.numeric});
  }
}
// A tied extreme offers no unique answer to a longest/shortest heuristic.
// Use the size of each pool to distinguish a useful cue from small fluctuations.
function checkLengths(items,label){
  for(const length of [s=>s.length,s=>s.split(/\s+/).length]){
    for(const [name,extreme] of [['longest',Math.max],['shortest',Math.min]]){
      let total=0,expected=0,variance=0,correct=0;
      for(const q of items){
        const sizes=q.choices.map(length);
        const value=extreme(...sizes);
        if(sizes.filter(n=>n===value).length!==1)continue;
        const p=1/sizes.length;
        total++;expected+=p;variance+=p*(1-p);
        if(sizes[0]===value)correct++;
      }
      if(expected>=5)assert.ok(Math.abs(correct-expected)<=2.75*Math.sqrt(variance),
        `${label} has a ${name} answer cue (${correct}/${total}, expected about ${Math.round(expected)})`);
    }
  }
}
function readNumber(value){
  const match=value.replaceAll(',','').replace('−','-').match(/^(-?)\$?(\d+(?:\.\d+)?)(.*)$/);
  assert.ok(match,'Invalid number '+value);
  return {number:Number(match[1]+match[2]),unit:value.replace(/[-−,\d.]/g,''),precision:match[2].split('.')[1]?.length||0};
}
// Compare final display values independently of the generator. A zero key
// still requires distinct choices at the stated precision.
function checkAlternatives(q,source){
  const [key,...others]=q.choices.map(text=>readNumber(text).number);
  others.forEach((n,i)=>{
    const text=q.choices[i+1];
    assert.ok(n!==key&&Math.abs(key-n)+1e-10>=0.02*Math.abs(key),
      `${q.id} rounds too close to the answer (${text} vs ${q.choices[0]})`);
    assert.ok(source?.alternatives.includes(text),q.id+' untraceable alternative '+text);
  });
  if(q.mistake){
    const {value,reason}=q.mistake;
    assert.ok(q.choices.slice(1).includes(value)&&reason.includes(value),q.id+' explanation refers to an absent option');
  }
}
// IRS Revenue Procedure 2026-35, ordinary individual rates, by tax year.
// https://www.irs.gov/pub/irs-drop/rp-26-35.pdf
const individualRates=new Map([[2027,[10,12,22,24,32,35,37]]]);
function checkRate(year,rate,id){
  assert.ok(individualRates.has(year),id+' missing reference schedule for '+year);
  assert.ok(individualRates.get(year).includes(rate),id+' invalid statutory marginal rate '+rate);
}
function checkLanguage(q){
  const text=[q.q,q.full,q.simple].join(' ');
  assert.doesNotMatch(text,/\b(?:gain|profit|increase|growth|appreciation|rise|upside) (?:of |is |by )?[-−]\$?\d|\b(?:earn|gain|rise by|increase by)s? [-−]\$?\d/i,q.id);
  for(const sentence of text.split(/(?<=[.!?])\s+/)){
    if(/\bwithout control\b/i.test(sentence)&&/\bsignificant influence\b/i.test(sentence)){
      assert.doesNotMatch(sentence,/\b(?:a|the) parent\b/i,q.id+' check control terminology');
    }
  }
}
// Independent transcription of CFA Institute's 2027 topic weights.
// https://www.cfainstitute.org/programs/cfa-program/candidate-resources/cbok
const official2027=[null,
  {ethics:[10,15],quant:[11,14],econ:[6,9],report:[11,14],corp:[6,9],equity:[11,14],
    bond:[11,14],deriv:[6,9],alt:[6,9],port:[8,12]},
  {ethics:[10,15],quant:[5,10],econ:[5,10],report:[10,15],corp:[5,10],equity:[10,15],
    bond:[10,15],deriv:[5,10],alt:[5,10],port:[10,15]},
  {alloc:[15,20],build:[15,20],perf:[5,10],risk:[10,15],ethics:[10,15],path:[30,35]}
];

module.exports=function quality(start,source){
  const app=start();
  const rows=source('objectives.txt').split(/\r?\n/).filter(s=>s&&!s.startsWith('#')).map(s=>s.split(/\s+/));
  const objectives=new Map([...rows,...app.studyObjectives]);
  const {bank}=app;
  const numeric=bank.filter(q=>q.numeric),conceptual=bank.filter(q=>!q.numeric);
  test('each calculation template supplies all promised input combinations or fails before registration',()=>{
    for(const [family,items] of groups(numeric,q=>q.family)){
      assert.equal(new Set(items.map(q=>q.q)).size,48,family);
      assert.equal(items.length,48,family);
    }
    const count=bank.length;
    const short=a=>['Only '+a,100,80,120,150,'Result #','Short #'];
    assert.throws(()=>app.studyCalc('cfp','tax','short','%',short,()=>100),/produced 9 .*expected 48/);
    assert.throws(()=>app.drill(1,'quant','%',a=>['Only '+a,1,2,3,'Long #','Short #']),/produced 9 .*expected 48/);
    assert.equal(bank.length,count);
    assert.ok(!app.studyObjectives.has('cfp:short')&&!app.studyChecks.has('cfp:short'));
  });
  test('all displayed alternatives are separated, local to the prompt and linked to matching feedback',()=>{
    for(const q of numeric){
      checkAlternatives(q,app.choiceSources.get(q.id));
      assert.doesNotMatch([q.full,q.simple,q.mistake?.reason].join(' '),/[@#]|(?:answer|option|choice) [A-D]\b/i,q.id);
      if(q.mistake){
        for(const value of q.choices){
          assert.equal(app.explanation(q,value).includes(q.mistake.reason),value===q.mistake.value,q.id);
        }
        assert.equal(app.explanation(q),q.full,q.id);
      }
    }
  });
  test('a nearby or absent wrong answer cannot generate a specific explanation',()=>{
    const prompt=(a,b,c)=>[`Case ${a},${b},${c}`,100,101,130,80,app.withMistake('Value #',101,'A common error gives @.'),'Plain #'];
    const result=app.calculationSet('test',3,'%',2,prompt);
    for(const row of result){
      assert.ok(!row.mistake);
      assert.ok(!row.choices.includes('101.00%'));
    }
    assert.throws(()=>app.calculationSet('near',3,'%',1,()=>['One',100,99,101,'#','#']),/more distinct/);
    for(const n of [100,-100,0]){
      const sample={id:'test',choices:[String(n),String(n+2),String(n-2)]};
      const sources={alternatives:sample.choices.slice(1)};
      checkAlternatives(sample,sources);
      assert.throws(()=>checkAlternatives({...sample,choices:[String(n),String(n? n+1:0)]},sources),/too close/);
      assert.throws(()=>checkAlternatives(sample,{alternatives:[]}),/untraceable/);
      assert.throws(()=>checkAlternatives({...sample,mistake:{value:'42',reason:'42'}},sources),/absent option/);
    }
  });
  test('statutory U.S. individual marginal rates agree with a dated schedule',()=>{
    const seen=new Set();
    for(const q of numeric.filter(q=>q.level==='cfp')){
      if(q.family!=='cfp:tax-equivalent-yield'&&!/federal.*(?:bracket|marginal rate)/i.test(q.q))continue;
      const year=Number(q.q.match(/\b20\d\d\b/)?.[0]);
      const rate=Number(q.q.match(/(?:marginal rate|bracket)[^%]*?\b(\d+(?:\.\d+)?)%/)?.[1]);
      checkRate(year,rate,q.id);
      seen.add(q.family);
    }
    assert.ok(seen.has('cfp:tax-equivalent-yield'));
    assert.throws(()=>checkRate(2027,27,'sample'),/invalid statutory/);
    assert.throws(()=>checkRate(1900,22,'sample'),/missing reference/);
    assert.deepEqual(Object.fromEntries(app.samplingTargets('cfp')),
      {conduct:8,principles:15,insurance:11,investment:17,tax:14,retirement:18,estate:10,psychology:7});
  });
  test('every calculation agrees with its displayed inputs, units, precision and scenario assumptions',()=>{
    for(const q of numeric){
      const name=objectives.get(q.family),fn=app.isCfa(q.level)?calculate[name]:app.studyChecks.get(q.family);
      assert.equal(typeof fn,'function','Add independent calculation for '+name);
      const inputs=q.q.replaceAll(',','').match(/\d+(?:\.\d+)?/g).map(Number);
      const expected=fn(...inputs);
      const values=q.choices.map(readNumber);
      const {number,unit,precision}=values[0];
      assert.ok(values.every(v=>Number.isFinite(v.number)&&v.unit===unit&&v.precision===precision),q.id);
      const tolerance=0.5*10**-precision+1e-8;
      assert.ok(Math.abs(number-expected)<=tolerance,`${q.id} expected ${expected}, got ${number}`);
      assert.equal(new Set(values.map(v=>v.number)).size,values.length,q.id);
    }
  });
  test('calculation families vary the numeric rank of the correct answer',()=>{
    for(const [name,items] of groups(numeric,q=>q.family)){
      const ranks=groups(items,q=>{
        const values=q.choices.map(s=>readNumber(s).number);
        return values.filter(v=>v<values[0]).length;
      });
      const width=items[0].choices.length;
      if(items.length>=width*3)assert.equal(ranks.size,width,name);
      if(items.length>=width*5)for(const list of ranks.values()){
        assert.ok(list.length<=items.length/width+3*Math.sqrt(items.length*(width-1))/width,name);
      }
    }
  });
  test('all options can occupy every screen position, including first questions',()=>{
    const positions=bank.map(q=>q.choices.map(()=>new Set()));
    const ids=bank.map(q=>q.id);
    for(let repeat=0;repeat<80;repeat++){
      const round=app.makeRound(ids,'Practice','all');
      round.cards.forEach((c,i)=>c.order.forEach((v,slot)=>positions[i][v].add(slot)));
    }
    positions.forEach((sets,i)=>sets.forEach(set=>assert.equal(set.size,bank[i].choices.length,bank[i].id)));
  });
  test('conceptual choices avoid length cues across levels, editions, pathways and subjects',()=>{
    checkLengths(conceptual,'whole bank');
    for(const level of app.trackIds){
      const items=conceptual.filter(q=>q.level===level);
      checkLengths(items,'level '+level);
      for(const key of ['topic','added27'])for(const [value,list] of groups(items,q=>q[key])){
        checkLengths(list,`${level} ${key} ${value}`);
      }
      if(level===3)for(const path of app.pathKeys)checkLengths(items.filter(q=>!app.pathKeys.includes(q.topic)||q.topic===path),path);
    }
  });
  test('each family has a distinct task within its level, including shared core and all topics',()=>{
    assert.ok(rows.every(row=>row.length===2));
    assert.equal(objectives.size,rows.length+app.studyObjectives.size);
    assert.deepEqual(new Set(objectives.keys()),new Set(bank.map(q=>q.family)));
    for(const list of groups(bank,q=>q.level).values())checkObjectives(list,objectives);
  });
  test('explanations use consistent signs and ownership terminology',()=>{
    bank.forEach(checkLanguage);
  });
  test('exam ranges agree with the independent published reference for this edition',()=>{
    for(let level=1;level<official2027.length;level++){
      const ranges=Object.fromEntries(Object.entries(app.blueprint[level]).map(([key,[a,b]])=>[key,[a,b]]));
      assert.deepEqual(ranges,official2027[level]);
      assert.deepEqual(new Set(app.topicKeys[level].map(k=>app.pathKeys.includes(k)?'path':k)),new Set(Object.keys(ranges)));
    }
  });

  test('bank parsers reject missing, shifted, extra and blank columns before adding any rows',()=>{
    for(const [parse,key] of [[app.concepts,''],[app.cases27,'example|']]){
      const valid=key+'question|right|wrong|other|standard|simple';
      const n=bank.length;
      for(const bad of [valid+'|extra',valid.replace('other|',''),valid.replace('standard',' '),
          valid.replace('question','question|continued'),'']){
        assert.throws(()=>parse(1,'bond',valid+'\n'+bad+(bad?'':'\n'+valid)),/row 2.*nonempty/);
        assert.equal(bank.length,n);
      }
    }
  });
  test('quality checks flag synthetic cues, repeated tasks, paraphrases and sign errors',()=>{
    const first={family:'a',q:'What happens to margins when variable costs increase and revenues remain unchanged?',
      choices:['They decrease','Rise','Stay'],full:'Sales stay the same while expenses rise.',simple:'Each sale costs more.'};
    const second={...first,family:'b',q:'Revenues remain unchanged and variable costs increase. What happens to margins?'};
    assert.throws(()=>checkObjectives([first,second],new Map([['a','cost'],['b','margin']])),/duplicate/);
    assert.throws(()=>checkObjectives([first,{...second,q:'An unrelated prompt'}],new Map([['a','cost'],['b','cost']])),/Repeated task/);
    assert.throws(()=>checkLengths(Array(40).fill(first),'sample'),/answer cue/);
    assert.throws(()=>checkLanguage({...first,simple:'This produces a gain of −1.25%.'}));
    assert.throws(()=>checkLanguage({...first,q:'A parent has significant influence without control.'}));
    assert.throws(()=>calculate['callable-effective-duration'](101,104,103,25,100,25),/negative convexity/);
  });
  const key='finch-cfa-v1';
  test('partial saves recover useful data without exposing invalid topics, answers or markup',()=>{
    const existing=app.session(),id=existing.cards[0].id;
    const valid=JSON.parse(JSON.stringify(existing));
    const badCard={...valid.cards[0],order:[0,0,1]};
    const data={level:1,tab:'tests',daily:-1,sound:false,levels:[null,{
      topic:'bogus',attempts:12,correct:7,saved:[id,id,'removed'],seen:{[id]:123,removed:true},
      practice:{all:valid},tests:{...valid,cards:[badCard]},review:{...valid,index:100},
      history:[{topic:'all',score:1,length:1,date:'<img src=x>'},null]
    },null,{pathway:'pm',paths:{pm:{topic:'private',practice:null,tests:valid}}}]};
    const recovered=start(new Map([[key,JSON.stringify(data)]]));
    assert.equal(recovered.xp(),70);
    assert.equal(recovered.today(),0);
    assert.equal(recovered.state.sound,false);
    assert.equal(recovered.current().topic,'all');
    assert.equal(recovered.session(),null);
    assert.equal(recovered.current().review,null);
    assert.equal(recovered.current().history.length,0);
    assert.deepEqual([...recovered.current().saved],[id]);
    assert.equal(recovered.current().seen[id],123);
    recovered.run('nav','practice');
    assert.equal(recovered.here(recovered.session()).id,id);
    recovered.run('level',3);
    assert.equal(recovered.study().topic,'all');
    assert.equal(recovered.study().tests,null);
    assert.ok(recovered.session().cards.every(c=>recovered.byID.get(c.id).level===3));
    for(const raw of ['{','null','{"levels":{}}','{"levels":[null,{}],"tab":"review"}']){
      const fresh=start(new Map([[key,raw]]));
      assert.equal(fresh.xp(),0);
      assert.ok(fresh.view());
    }
  });
  test('a legacy numeric pick keeps its meaning while retired exercises retain the matching skill',()=>{
    const storage=new Map();
    const first=start(storage);
    const p=first.current();
    const [chosen]=first.bank.filter(q=>q.numeric&&!q.added27);
    p.practice.all=first.makeRound([chosen.id],'Practice','all');
    first.choose(1);
    first.advance();
    const old=JSON.parse(storage.get(key));
    delete old.version;
    old.levels[2].missed=['y27_2_econ_ppp-0','y27_2_bond_oas-0'];
    old.levels[3].saved=['y27_3_pm_execution-0','math73-5'];
    storage.set(key,JSON.stringify(old));
    const second=start(storage);
    const card=second.here(second.session());
    assert.ok(card.original&&card.graded);
    assert.equal(card.pick,first.here(first.session()).pick);
    assert.deepEqual([...second.state.levels[2].missed],['2econ0-0','2bond2-0']);
    assert.deepEqual([...second.state.levels[3].saved],['3build5-0','math42-5']);
    assert.equal(start(storage).view(),second.view());
  });
  test('reset needs confirmation, supports cancellation and leaves other sites’ data alone',()=>{
    const storage=new Map([['another-app','keep']]);
    const session=start(storage);
    session.run('bookmark');
    session.choose(session.here(session.session()).order.indexOf(0));
    session.advance();
    session.run('stats');
    assert.match(session.modal(),/Reset progress/);
    session.run('confirmReset');
    assert.equal(session.xp(),10);
    session.run('reset');
    assert.match(session.modal(),/Keep my progress/);
    session.run('close');
    assert.equal(start(storage).xp(),10);
    session.run('stats');
    session.run('reset');
    session.run('confirmReset');
    const after=start(storage);
    assert.equal(after.xp(),0);
    assert.equal(after.today(),0);
    assert.equal(after.current().saved.length,0);
    assert.equal(storage.get('another-app'),'keep');
    const blocked=start({get(){throw Error('blocked')},set(){throw Error('blocked')}});
    blocked.run('bookmark');
    assert.equal(blocked.current().saved.length,1);
  });
  test('source downloads use GitHub with a revision pin when packaged',()=>{
    const repo='https://github.com/zhiqi-mathias/Finch-CFA-Practice';
    const sha='1a'.repeat(20);
    for(const [instance,ref] of [[app,'refs/heads/main'],[start(new Map(),sha),sha]]){
      instance.run('stats');
      assert.ok(instance.modal().includes(`href="${repo}/archive/${ref}.zip"`));
      assert.doesNotMatch(instance.modal(),/chatgpt\.site/);
    }
    assert.ok(source('README.md').includes(`${repo}/archive/refs/heads/main.zip`));
  });
};
