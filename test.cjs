// Run the same scripts as index.html in a fresh browser-like context for each test.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

const source = name => readFileSync(join(__dirname, name), 'utf8');
const scripts = Array.from(source('index.html').matchAll(/<script src="([^"]+)"/g),
  ([, name]) => new vm.Script(source(name), { filename: name }));

function start(storage = new Map(), revision = '', migrateExam = '') {
  let seed = 1234;
  const math = Object.create(Math);
  math.random = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 2**32;
  const elements = new Map(), listeners = {};
  const stub = () => ({
    dataset: {}, showModal() { this.open = true; }, close() { this.open = false; },
    addEventListener() {}, setAttribute() {}, focus() {}, classList: { add() {}, remove() {} },
    getBoundingClientRect: () => ({ bottom: 100 })
  });
  const context = vm.createContext({
    Math: math,
    document: {
      documentElement: stub(),
      addEventListener(name,fn) { listeners[name]=fn; }, querySelector: sel => sel.startsWith('meta[') ? { content: revision } : stub(), querySelectorAll: () => [],
      getElementById(id) {
        if (!elements.has(id)) elements.set(id, stub());
        return elements.get(id);
      }
    },
    keyPress: key => listeners.keydown({key,target:{matches:()=>false},preventDefault(){}}),
    selectCorrect: index => listeners.change({target:{
      matches: selector => selector==='[data-correct-index]', value:String(index)
    }}),
    window: { scrollTo() {}, addEventListener() {} }, innerHeight: 900,
    localStorage: { getItem: k => storage.get(k), setItem: (k, v) => storage.set(k, v) },
    setTimeout() {}, clearTimeout() {}
  });
  for (const script of scripts) {
    if(migrateExam&&script===scripts.at(-2))vm.runInContext(migrateExam,context);
    script.runInContext(context);
  }
  return vm.runInContext(`({
    lookup,examBank,examComparison,examPool,examRight,examSelect,examInput,examPoints,bank, topicKeys, get state(){return state}, session, current, pool, draw, here, choose, advance, run,
    makeRound, concepts, cases27, restore, pathKeys, score, xp, today, byID, study, change, settings, pathway, reviewIds,
    blueprint, mixCounts, topicLabel, modal: () => dialog.innerHTML, keyPress, selectCorrect, explaining,
    programOf, tracks, programs, trackIds, trackName, studyChecks, studyObjectives, studyCases, studyCalc,
    choiceSources, calculationSet, drill, withMistake, explanation, questionFor,
    samplingTargets, isCfa, hints, element: id => el(id).innerHTML,
    view: () => el('workspace').innerHTML
  })`, context);
}

test('questions have the correct number of distinct choices and two explanations', () => {
  const { bank, byID, isCfa } = start();
  assert.equal(byID.size, bank.length);
  assert.equal(new Set(bank.map(q => q.q)).size, bank.length);
  const templates = new Map();
  for (const q of bank) {
    assert.equal(q.choices.length, isCfa(q.level)?3:4, q.id);
    assert.equal(new Set(q.choices).size, q.choices.length, q.id);
    assert.ok(q.full && q.simple && q.full !== q.simple, q.id);
    assert.doesNotMatch(JSON.stringify(q), /NaN|undefined|Infinity|#|\.\d{7}/);
    if (q.numeric) {
      assert.ok(q.full.includes(q.choices[0]), q.id);
      assert.ok(q.simple.includes(q.choices[0]), q.id);
      if(isCfa(q.level))templates.set(q.family, 1 + (templates.get(q.family) || 0));
    }
  }
  const sizes = new Set(templates.values());
  if (sizes.size === 1) {
    assert.ok(source('README.md').includes(`${templates.size} templates with ${[...sizes][0]} input combinations each`));
  }
});

test('practice rounds and tests respect topic, level and available questions', () => {
  const app = start();
  for (const level of app.trackIds) {
    app.state.level = level;
    if (level === 3) app.run('pathway', 'all');
    for (const topic of ['all', ...app.topicKeys[level]]) {
      app.current().topic = topic;
      assert.ok(app.pool(topic).length>0);
      assert.equal(app.session().cards.length, Math.min(10,app.pool(topic).length));
      for (const size of [10, 20, 40, 10]) {
        const ids = app.draw(size, topic, false);
        assert.equal(ids.length, Math.min(size, app.pool(topic).length));
        assert.equal(new Set(ids).size, ids.length);
        for (const id of ids) {
          const q = app.byID.get(id);
          assert.equal(q.level, level);
          if (topic !== 'all') assert.equal(q.topic, topic);
          app.current().seen[id] = Date.now();
        }
      }
    }
  }
});

function answer(app, correct) {
  const card = app.here(app.session());
  app.choose(card.order.indexOf(correct ? 0 : 1));
  app.advance();
  return app.byID.get(card.id);
}

test('appearance defaults to System, survives a restart and preserves selected answers', () => {
  const storage = new Map();
  const app = start(storage);
  assert.equal(app.state.theme, 'system');
  app.choose(1);
  const card = app.here(app.session());
  app.run('toggleTheme');
  assert.equal(app.state.theme, 'dark');
  assert.equal(app.here(app.session()), card);
  app.run('theme', 'invalid');
  const reopened = start(storage);
  assert.equal(reopened.state.theme, 'dark');
  assert.equal(reopened.here(reopened.session()).pick, card.pick);
  assert.equal(reopened.today(), 0);
  for (const theme of [undefined, 'invalid', null]) {
    const old = JSON.parse(storage.get('finch-cfa-v1'));
    old.theme = theme;
    storage.set('finch-cfa-v1', JSON.stringify(old));
    assert.equal(start(storage).state.theme, 'system');
  }
});

test('feedback survives a reload and a successful retry removes the mistake', () => {
  const storage = new Map();
  const app = start(storage);
  const q = answer(app, false);
  assert.ok(app.view().includes(q.full));
  app.run('flip');
  assert.ok(app.view().includes(q.simple));
  const resumed = start(storage);
  assert.ok(resumed.view().includes(q.simple));
  assert.ok(resumed.current().missed.includes(q.id));
  resumed.run('nav', 'review');
  resumed.run('reviewOne', q.id);
  answer(resumed, true);
  assert.equal(resumed.current().missed.length, 0);
  assert.equal(resumed.xp(), 10);
  assert.equal(resumed.today(), 2);
});

test('tapping Review again and relaunching retain the answer and originating list', () => {
  const storage = new Map();
  const app = start(storage);
  const q = answer(app, false);
  app.current().saved.push(q.id);
  app.run('nav', 'review');
  app.run('reviewType', 'saved');
  app.run('reviewAll');
  app.choose(1);
  const round = app.session();
  app.run('nav', 'review');
  assert.equal(app.session(), round);
  const next = start(storage);
  const card = next.here(next.session());
  assert.equal(card.id, q.id);
  assert.equal(card.pick, card.order[1]);
  assert.equal(card.graded, false);
  next.run('exit');
  assert.match(next.view(), /class="active" data-act="reviewType" data-value="saved"/);
  assert.equal(next.today(), 1);
});

test('a completed test records its score and only retries incorrect answers', () => {
  const app = start();
  app.run('level', '3');
  app.run('pathway', 'pm');
  app.run('nav', 'tests');
  app.run('size', '10');
  app.run('start');
  for (let i = 0; i < 10; i++) {
    answer(app, i < 6);
    app.advance();
  }
  assert.ok(app.session().done);
  assert.equal(app.score(app.session()), 6);
  assert.equal(app.study().history[0].score, 6);
  app.run('nav', 'tests');
  assert.ok(app.session().done);
  assert.equal(app.study().history.length, 1);
  app.run('retry');
  assert.equal(app.session().cards.length, 4);
  assert.ok(app.session().cards.every(c => app.current().missed.includes(c.id)));
});

const paths = ['pm', 'private', 'wealth'];
test('only Level III asks for a pathway, before practice, tests or review', () => {
  for (const tab of ['practice', 'tests', 'review']) {
    const app = start();
    app.run('nav', tab);
    for (const level of [1, 2]) {
      app.run('level', level);
      assert.doesNotMatch(app.settings(), /data-pathway/);
    }
    app.run('level', 3);
    assert.equal(app.session(), null);
    assert.equal(app.pool().length, 0);
    assert.match(app.view(), /Choose your pathway/);
    assert.match(app.settings('mobile-'), /id="mobile-pathway"/);
    for (const key of paths) assert.ok(app.view().includes(`data-value="${key}"`));
  }
});

test('Level III sets use the selected specialty and core in the displayed proportions', () => {
  for (const path of paths) {
    const app = start();
    app.run('level', 3);
    app.run('pathway', path);
    const check = (count, expected) => {
      const ids = app.session().cards.map(card => card.id);
      assert.equal(ids.length, count);
      assert.equal(new Set(ids).size, count);
      const special = ids.map(id => app.byID.get(id).topic).filter(t => paths.includes(t));
      assert.equal(special.length, expected);
      assert.ok(special.every(t => t === path));
    };
    assert.equal(app.pool().length, app.pool('core').length + app.pool(path).length);
    for (const other of paths.filter(t => t !== path)) {
      assert.equal(app.pool(other).length, 0);
      assert.ok(!app.settings().split('data-topic')[1].includes(`value="${other}"`));
    }
    check(10, 3);
    app.change('topic', 'core');
    check(10, 0);
    app.change('topic', path);
    check(10, 10);
    app.change('topic', 'all');
    app.run('nav', 'tests');
    for (const size of [10, 20, 40]) {
      app.run('size', size);
      assert.ok(app.view().includes(`${size * 0.7} core · ${size * 0.3} pathway`));
      app.run('start');
      check(size, size * 0.3);
      app.run('again');
    }
  }
});

test('switching and reloading preserves in-progress work and filters review by pathway', () => {
  const storage = new Map();
  let app = start(storage);
  app.run('level', 3);
  app.run('pathway', 'private');
  app.change('topic', 'private');
  const missed = answer(app, false);
  const core = app.pool('core')[0];
  app.current().saved.push(core.id, missed.id);
  app.run('nav', 'tests');
  app.run('start');
  const answered = answer(app, true);
  app.run('pathway', 'wealth');
  assert.equal(app.session(), null);
  assert.equal(app.study().topic, 'all');
  app.run('nav', 'review');
  assert.equal(app.reviewIds('missed').length, 0);
  assert.deepEqual([...app.reviewIds('saved')], [core.id]);
  app.run('reviewAll');
  assert.equal(app.here(app.session()).id, core.id);
  app.run('nav', 'tests');
  app.run('pathway', 'private');
  app = start(storage);
  assert.equal(app.pathway(), 'private');
  assert.equal(app.here(app.session()).id, answered.id);
  assert.equal(app.here(app.session()).graded, true);
  assert.equal(app.xp(), 10);
  assert.equal(app.today(), 2);
  app.run('nav', 'practice');
  assert.equal(app.here(app.session()).id, missed.id);
  assert.ok(app.reviewIds('missed').includes(missed.id));
  assert.equal(app.reviewIds('saved').length, 2);
});

test('pre-pathway Level III progress remains accessible through All pathways', () => {
  const storage = new Map();
  const app = start(storage);
  app.run('level', 3);
  app.run('pathway', 'all');
  const original = answer(app, true);
  const saved = JSON.parse(storage.get('finch-cfa-v1'));
  delete saved.levels[3].pathway;
  storage.set('finch-cfa-v1', JSON.stringify(saved));
  const upgraded = start(storage);
  assert.match(upgraded.view(), /Choose your pathway/);
  upgraded.run('pathway', 'wealth');
  upgraded.run('level', 1);
  upgraded.run('level', 3);
  assert.equal(upgraded.pathway(), 'wealth');
  upgraded.run('pathway', 'all');
  assert.equal(upgraded.here(upgraded.session()).id, original.id);
  assert.equal(upgraded.here(upgraded.session()).graded, true);
  assert.equal(upgraded.xp(), 10);
});

test('2027 inventory, current topic names and seven Ethics groups at all three levels', () => {
  const app = start();
  const cases = app.bank.filter(q => q.added27);
  const count = n => n.toLocaleString('en-US');
  const calc = cases.filter(q => q.numeric);
  const templates = new Set(calc.map(q => q.family)).size;
  const readme = source('README.md');
  assert.ok(readme.includes(`${count(cases.length-calc.length)} conceptual questions and ${count(calc.length)} calculation variants from ${templates} new templates`));
  for (const level of [1,2,3,null]) {
    const items = app.bank.filter(q => app.isCfa(q.level)&&(!level || q.level===level));
    const concepts = items.filter(q => !q.numeric).length;
    const label = level ? 'I'.repeat(level) : 'All';
    const row = [label, count(concepts), count(items.length-concepts), count(items.length)].join(' | ');
    assert.ok(readme.replaceAll('**','').includes(`| ${row} |`), 'Update question totals for '+label);
  }
  for (const level of [1,2,3]) {
    const items = app.bank.filter(q => q.level === level);
    for (const group of ['I','II','III','IV','V','VI','VII']) {
      const q = app.byID.get(`y27_${level}_ethics_${group}-0`);
      assert.ok(q && q.full.includes(`Standard ${group}(`), q?.id);
    }
    for(const topic of app.topicKeys[level]) {
      assert.ok(items.some(q => q.topic===topic && q.added27), topic);
    }
  }
  for(const [key, label] of Object.entries({corp:'Corporate Finance', equity:'Equities',
    port:'Portfolio Construction', deriv:'Derivatives and Risk Management'})) {
    assert.equal(app.topicLabel(key), label);
  }
  const first = cases.filter(q=>q.level===1).map(q=>[q.q,q.choices[0],q.full].join(' ')).join(' ');
  for(const term of ['bootstrap','Monte Carlo','language model','artificial intelligence',
    'PESTLE','initiating coverage','two-factor','portfolio variance']) assert.ok(first.includes(term),term);
});

test('40-question mixes meet official bands and smaller sessions round within one question', () => {
  const app = start();
  for(const level of [1,2,3]) {
    app.run('level',level);
    if (level===3) app.run('pathway','wealth');
    const targets=app.blueprint[level];
    assert.equal(Object.values(targets).reduce((total, entry) => total+entry[2], 0),100);
    for(const n of [10,20,40]) for(let repeat=0;repeat<12;repeat++){
      const ids=app.draw(n,'all',false);
      assert.equal(new Set(ids).size,n);
      const counts={};
      for(const id of ids){
        const {topic}=app.byID.get(id);
        const key=paths.includes(topic)?'path':topic;
        counts[key]=(counts[key]||0)+1;
      }
      for(const [key,[low,high,target]] of Object.entries(targets)){
        const count=counts[key]||0;
        assert.ok(low<=target && target<=high, key);
        assert.ok(Math.abs(count-n*target/100)<1, key);
        if(n===40) assert.ok(count*100/n>=low && count*100/n<=high,key);
      }
    }
  }
});

test('the 2027 guide, focused round, test and review respect the chosen pathway', () => {
  for(const level of [1,2,3]){
    const app=start();
    app.run('level',level);
    if(level===3) app.run('pathway','private');
    const savedRound=app.session();
    app.run('settings');
    assert.match(app.modal(), /2027 guide/);
    app.run('guide');
    assert.match(app.modal(), /2027 exam topic weights/);
    assert.match(app.modal(), /www.cfainstitute.org/);
    if(level===3){
      assert.ok(app.modal().includes(`${app.pool().length.toLocaleString('en-US')} exercises including core`));
      assert.match(app.modal(), /private-markets-pathway/);
      assert.doesNotMatch(app.modal(), /private-wealth-pathway/);
    }
    app.run('practice27');
    assert.equal(app.study().topic,'new27');
    assert.ok(app.session().cards.every(c=>app.byID.get(c.id).added27));
    const missed=answer(app,false);
    assert.ok(app.view().includes(missed.full));
    app.run('flip');
    assert.ok(app.view().includes(missed.simple));
    app.change('topic','all');
    assert.equal(app.session(),savedRound);
    app.run('nav','tests');
    app.change('topic','new27');
    app.run('size',40);
    app.run('start');
    const cards=app.session().cards;
    assert.equal(cards.length,40);
    assert.equal(new Set(cards.map(c=>c.id)).size,40);
    assert.ok(cards.every(c=>{
      const q=app.byID.get(c.id);
      return q.added27 && q.level===level && !['pm','wealth'].includes(q.topic);
    }));
    app.run('nav','review');
    assert.ok(app.reviewIds('missed').includes(missed.id));
  }
});


require('./quality.cjs')(start, source);

// Mixed number/string level IDs are part of the storage contract. CFA retained
// its original numeric IDs, so old saves can be restored without remapping.
const extraTracks=['frm1','frm2','caia1','caia2','cfp'];
test('all five additional tracks have tailored guides, topics and independent weighted draws',()=>{
  const app=start();
  const providers={FRM:'garp.org',CAIA:'caia.org',CFP:'cfp.net'};
  const expected={
    frm1:[20,20,30,30],frm2:[20,20,20,15,15,10],
    caia1:[10,22.5,17.5,12.5,12.5,17.5,7.5],
    caia2:[10,10,10,10,10,12.5,10,10,10,7.5],
    cfp:[8,15,11,17,14,18,10,7]
  };
  assert.deepEqual([...app.trackIds],[1,2,3,...extraTracks]);
  for(const id of extraTracks){
    const program=app.programOf(id);
    app.run('level',id);
    assert.equal(app.state.level,id);
    assert.match(app.settings(),new RegExp('data-value="'+program+'" aria-pressed="true"'));
    assert.ok(app.element('mobile-exams').includes(`data-value="${program}" aria-pressed="true"`));
    assert.doesNotMatch(app.settings(),/new27|data-pathway|CFA level/);
    assert.ok(app.pool().some(q=>q.numeric)&&app.pool().some(q=>!q.numeric),id);
    const weights=app.samplingTargets(id);
    assert.deepEqual(Array.from(weights,([,w])=>w),expected[id],id);
    assert.equal(weights.reduce((n,[,w])=>n+w,0),100);
    for(const [key] of weights){
      assert.ok(app.settings().includes(app.topicLabel(key)));
      assert.ok(app.pool(key).some(q=>!q.numeric),key);
    }
    for(const n of [10,20,40])for(let i=0;i<8;i++){
      const draw=app.draw(n,'all',false);
      assert.equal(draw.length,n);
      assert.equal(new Set(draw).size,n);
      for(const [key,target] of weights){
        const count=draw.filter(q=>app.byID.get(q).topic===key).length;
        assert.ok(Math.abs(count-n*target/100)<1,`${id} ${key}, size ${n}`);
      }
    }
    app.run('settings');
    app.run('guide');
    const guide=app.modal();
    assert.ok(guide.includes(app.trackName(id)) && guide.includes(providers[program]));
    assert.ok(guide.includes(app.pool().length.toLocaleString('en-US')+' exercises'));
    assert.doesNotMatch(guide,/CFA Institute|2027 additions|undefined/);
    if(id==='caia2')assert.match(guide,/constructed-response/);
    if(id==='cfp')assert.match(guide,/U\.S\./);
    app.run('close');
    app.run('stats');
    assert.ok(app.modal().includes(app.trackName(id))&&app.modal().includes(providers[program]));
    app.run('close');
  }
});

test('a fourth keyboard shortcut works for four options and leaves CFA answers unchanged',()=>{
  const app=start();
  const old=app.here(app.session());
  app.keyPress('D');
  assert.equal(old.pick,null);
  assert.doesNotMatch(app.hints(app.session()),/<kbd>D/);
  for(const id of extraTracks){
    app.run('level',id);
    const round=app.session(),card=app.here(round);
    assert.equal(card.order.length,4);
    assert.ok(app.hints(round).includes('<kbd>D</kbd>'));
    assert.equal((app.view().match(/data-act="pick"/g)||[]).length,4);
    app.keyPress('d');
    assert.equal(card.pick,card.order[3]);
    app.keyPress('Enter');
    assert.ok(card.graded);
    assert.equal(app.score(round),Number(card.order[3]===0));
    app.keyPress('Enter');
    assert.equal(round.index,1);
  }
});

test('switching exams preserves each part, open test, topic, saved item and review list on reload',()=>{
  const store=new Map();
  let app=start(store);
  app.run('level',3);app.run('pathway','private');
  const prior=answer(app,true);
  const pending=new Map();
  for(const id of extraTracks){
    app.run('level',id);
    app.change('topic',app.topicKeys[id][0]);
    app.run('nav','tests');
    app.run('size',10);app.run('start');
    app.run('bookmark');
    const question=answer(app,false);
    assert.ok(app.view().includes(question.full));
    app.run('flip');
    assert.ok(app.view().includes(question.simple));
    app.run('flip');
    pending.set(id,{question,order:[...app.here(app.session()).order]});
  }
  app=start(store);
  assert.equal(app.state.level,'cfp');
  assert.equal(app.xp(),10);
  assert.equal(app.today(),1+pending.size);
  for(const [name,id] of [['FRM','frm2'],['CAIA','caia2'],['CFA',3],['CFP','cfp']]){
    app.run('program',name);
    assert.equal(app.state.level,id);
    if(id===3)assert.equal(app.pathway(),'private');
  }
  for(const [id,{question,order}] of pending){
    app.run('level',id);
    app.run('nav','tests');
    const card=app.here(app.session());
    assert.equal(card.id,question.id);
    assert.ok(card.graded&&app.view().includes(question.full));
    assert.deepEqual([...card.order],order);
    assert.deepEqual([...app.reviewIds('missed')],[card.id]);
    assert.deepEqual([...app.reviewIds('saved')],[card.id]);
    assert.equal(app.study().topic,app.topicKeys[id][0]);
    app.run('nav','review');app.run('reviewAll');
    assert.equal(answer(app,true).id,card.id);
    assert.equal(app.current().missed.length,0);
  }
  app.run('program','CFA');app.run('nav','practice');
  assert.equal(app.here(app.session()).id,prior.id);
  assert.equal(app.xp(),60);
  assert.equal(app.today(),11);
});

test('all exam tests finish, record separate history and retry the correct missed cards',()=>{
  const app=start();
  app.run('nav','tests');
  for(const id of extraTracks){
    app.run('level',id);app.run('size',40);app.run('start');
    assert.equal(app.study().history.length,0);
    const missed=[];
    for(let i=0;i<40;i++){
      const q=answer(app,i%4!==0);
      assert.equal(q.level,id);
      if(i%4===0)missed.push(q.id);
      app.advance();
    }
    assert.ok(app.session().done);
    assert.equal(app.study().history[0].score,30);
    assert.ok(app.view().includes(app.trackName(id)));
    app.run('retry');
    assert.deepEqual(Array.from(app.session().cards,c=>c.id),missed);
    app.run('nav','tests');
  }
});

test('a CFA-only save upgrades and malformed cross-program cards cannot enter a session',()=>{
  const store=new Map(),app=start(store);
  app.run('level',2);
  const prior=answer(app,true);
  const key='finch-cfa-v1';
  const state=JSON.parse(store.get(key));
  state.version=2;
  delete state.lastLevel;
  state.levels=[null,...[1,2,3].map(k=>state.levels[k])];
  store.set(key,JSON.stringify(state));
  const upgraded=start(store);
  assert.equal(upgraded.state.level,2);
  assert.equal(upgraded.here(upgraded.session()).id,prior.id);
  assert.equal(upgraded.xp(),10);
  upgraded.run('program','FRM');
  assert.equal(upgraded.state.level,'frm1');
  upgraded.run('program','CFA');
  assert.equal(upgraded.state.level,2);
  const tampered=JSON.parse(store.get(key));
  tampered.level='cfp';
  tampered.lastLevel.FRM='cfp';
  tampered.levels.cfp.tests=tampered.levels.frm1.practice.all;
  tampered.levels.cfp.saved=[prior.id];
  tampered.levels.cfp.topic='new27';
  const safe=upgraded.restore(tampered);
  assert.equal(safe.lastLevel.FRM,'frm1');
  assert.equal(safe.levels.cfp.tests,null);
  assert.equal(safe.levels.cfp.saved.length,0);
  assert.equal(safe.levels.cfp.topic,'all');
  upgraded.run('program','CFP');
  upgraded.run('bookmark');
  upgraded.run('stats');upgraded.run('reset');upgraded.run('confirmReset');
  const reset=start(store);
  assert.equal(reset.xp(),0);
  assert.equal(reset.state.levels.cfp.saved.length,0);
});

test('new case files reject malformed and shifted columns',()=>{
  const app=start();
  const n=app.bank.length;
  for(const bad of ['example|text|one|two|three|four|standard',
    'example|text|one|two|three||standard|simple','example|text|extra|one|two|three|four|standard|simple']){
    assert.throws(()=>app.studyCases('cfp','tax',bad),/nonempty fields/);
  }
  assert.equal(app.bank.length,n);
});

test('published exercise counts agree with the generated questions in every new exam',()=>{
  const app=start(),readme=source('README.md').replaceAll('**','');
  for(const id of [...extraTracks,null]){
    const rows=app.bank.filter(q=>!id||q.level===id);
    const label=id?app.trackName(id):'All exams including CFA';
    const concepts=rows.filter(q=>!q.numeric).length;
    const values=[concepts,rows.length-concepts,rows.length].map(n=>n.toLocaleString('en-US'));
    assert.ok(readme.includes(`| ${label} | ${values.join(' | ')} |`),`Verify ${label} ${values.join(', ')}`);
  }
});

function learningRecord(app) {
  const {attempts,correct,missed,saved,seen}=app.current();
  return JSON.stringify({attempts,correct,missed,saved,seen,days:app.state.days,
    xp:app.xp(),round:app.session(),history:app.study().history});
}

test('correct explanations are optional, use the displayed letter and never regrade a card',()=>{
  const app=start();
  for(const id of app.trackIds){
    app.run('level',id);
    if(id===3)app.run('pathway','pm');
    const card=app.here(app.session());
    app.run('explain');
    assert.ok(!app.explaining());
    assert.doesNotMatch(app.view(),/Show explanation/);
    const q=answer(app,true);
    assert.match(app.view(),/Show explanation/);
    assert.ok(!app.explaining());
    const before=learningRecord(app);
    app.run('explain');
    assert.ok(app.explaining());
    assert.ok(app.modal().includes(q.q)&&app.modal().includes(q.full),q.id);
    assert.ok(app.modal().includes(`<b>${'ABCD'[card.order.indexOf(0)]}</b><span>${q.choices[0]}</span>`));
    app.keyPress('Enter');
    app.keyPress('B');
    app.run('flip');
    assert.ok(app.explaining()&&app.modal().includes(q.simple));
    assert.equal(app.state.mode,'Simple');
    app.run('guess',q.id);
    assert.match(app.modal(),/In Review · Guessed/);
    assert.deepEqual([...app.reviewIds('guessed')],[q.id]);
    app.run('guess',q.id);
    assert.equal(app.reviewIds('guessed').length,0);
    app.run('flip');
    app.run('close');
    assert.equal(learningRecord(app),before);
    app.advance();
    const wrong=answer(app,false);
    assert.ok(app.view().includes(wrong.full));
    assert.doesNotMatch(app.view(),/Show explanation/);
    app.run('explain');
    app.run('guess',wrong.id);
    assert.ok(!app.explaining());
    assert.deepEqual([...app.current().missed],[wrong.id]);
    assert.equal(app.current().guessed.length,0);
  }
});

test('test results browse only correct answers, support jumps and isolate guessed cards from retry',()=>{
  const storage=new Map();
  let app=start(storage);
  app.run('program','FRM');
  app.run('nav','tests');
  app.run('size',40);
  app.run('start');
  const questions=[];
  for(let i=0;i<40;i++){
    questions.push(answer(app,[1,7,39].includes(i)));
    app.advance();
  }
  app=start(storage);
  const record=learningRecord(app);
  assert.match(app.view(),/Review correct answers \(3\)/);
  assert.equal(app.study().history[0].score,3);
  app.run('explain');
  assert.ok(app.modal().includes(questions[1].full));
  assert.match(app.modal(),/Question 2 · 1 of 3 correct/);
  assert.doesNotMatch(app.modal(),/Question 1 ·/);
  app.run('explain','1');
  assert.ok(app.modal().includes(questions[7].full));
  app.run('guess',questions[0].id);
  assert.equal(app.current().guessed.length,0);
  app.run('guess',questions[7].id);
  app.selectCorrect(2);
  assert.ok(app.modal().includes(questions[39].q));
  assert.match(app.modal(),/Question 40 · 3 of 3 correct/);
  app.run('explain',3);
  assert.ok(app.modal().includes(questions[39].q));
  app.run('explain',1);
  assert.match(app.modal(),/In Review · Guessed/);
  app.run('close');
  assert.equal(learningRecord(app),record);
  app.run('retry');
  assert.equal(app.session().cards.length,37);
  assert.ok(app.session().cards.every(c=>app.current().missed.includes(c.id)));
  assert.deepEqual([...app.current().guessed],[questions[7].id]);
});

test('guesses survive reload and repeated correct answers until deliberately removed',()=>{
  const storage=new Map();
  let app=start(storage);
  app.run('program','CFP');
  app.run('bookmark');
  const first=answer(app,true);
  app.run('explain');
  app.run('guess',first.id);
  app.run('close');
  app=start(storage);
  assert.equal(app.xp(),10);
  assert.equal(app.today(),1);
  app.run('nav','review');
  assert.match(app.view(),/data-value="guessed" aria-pressed="true"/);
  assert.ok(app.view().includes(first.q));
  app.run('reviewAll');
  answer(app,true);
  app.advance();
  assert.match(app.view(),/Review correct answers \(1\)/);
  app.run('explain');
  assert.ok(app.modal().includes(first.full));
  assert.match(app.modal(),/In Review · Guessed/);
  assert.doesNotMatch(app.modal(),/data-correct-index/);
  app.run('close');
  app.run('again');
  app.run('reviewType','guessed');
  app.run('removeGuess',first.id);
  assert.match(app.view(),/No guesses to review/);
  assert.equal(app.current().guessed.length,0);
  assert.equal(app.current().missed.length,0);
  assert.deepEqual([...app.current().saved],[first.id]);
  assert.equal(app.today(),2);
  assert.equal(app.xp(),20);
  assert.equal(start(storage).current().guessed.length,0);
});

test('guesses respect exam and Level III pathway filters, old saves and reset',()=>{
  const storage=new Map();
  const app=start(storage);
  app.run('level',3);app.run('pathway','private');
  const guessed=[];
  for(const topic of ['core','private']){
    app.change('topic',topic);
    const q=answer(app,true);
    app.run('explain');app.run('guess',q.id);app.run('close');
    guessed.push(q.id);
  }
  app.run('pathway','wealth');app.run('nav','review');
  assert.deepEqual([...app.reviewIds('guessed')],[guessed[0]]);
  app.run('removeGuess',guessed[1]);
  app.run('pathway','private');
  assert.deepEqual([...app.reviewIds('guessed')],guessed);
  app.run('program','CAIA');
  assert.equal(app.reviewIds('guessed').length,0);
  const saved=JSON.parse(storage.get('finch-cfa-v1'));
  delete saved.levels.caia1.guessed;
  saved.levels[3].guessed.push('missing',guessed[0],'1bond0-0');
  const restored=app.restore(saved);
  assert.equal(restored.levels.caia1.guessed.length,0);
  assert.deepEqual([...restored.levels[3].guessed],guessed);
  app.run('stats');app.run('reset');app.run('confirmReset');
  assert.equal(start(storage).state.levels[3].guessed.length,0);
});

test('practice results handle all correct, all incorrect and an optional explanation round trip',()=>{
  const app=start();
  for(const right of [true,false]){
    const r=app.session();
    for(let i=0;i<r.cards.length;i++){
      answer(app,right);app.advance();
    }
    const record=learningRecord(app);
    assert.equal(app.view().includes('Review correct answers'),right);
    app.run('explain');
    assert.equal(!!app.explaining(),right);
    if(right){
      app.selectCorrect(r.cards.length-1);
      const id=r.cards.at(-1).id;
      app.run('guess',id);
      assert.deepEqual([...app.current().guessed],[id]);
      app.run('close');
    }
    assert.equal(learningRecord(app),record);
    app.run('again');
  }
});

test('a worked mistake appears only for the chosen value and stays out of correct and simple feedback',()=>{
  const app=start();
  const q=app.bank.find(q=>q.level===1&&q.mistake);
  const attempt=choice=>{
    app.current().practice.all=app.makeRound([q.id],'Practice','all');
    app.choose(app.here(app.session()).order.indexOf(choice));
    app.advance();
  };
  attempt(q.choices.indexOf(q.mistake.value));
  assert.ok(app.view().includes(q.mistake.reason));
  app.run('flip');
  assert.ok(app.view().includes(q.simple)&&!app.view().includes(q.mistake.reason));
  app.run('flip');
  attempt(q.choices.findIndex((v,i)=>i&&v!==q.mistake.value));
  assert.ok(!app.view().includes(q.mistake.reason));
  attempt(0);app.run('explain');
  assert.ok(app.modal().includes(q.full)&&!app.modal().includes(q.mistake.reason));
});

test('older calculation attempts preserve credit and the original tax assumption without relabeling choices',()=>{
  const key='finch-cfa-v1',storage=new Map();
  const app=start(storage);
  app.run('level','cfp');
  const id='cfp:tax-equivalent-yield-164',p=app.current();
  p.practice.all=app.makeRound([id],'Practice','all');
  p.guessed=[id];p.saved=[id];
  const card=app.here(app.session());
  app.choose(card.order.indexOf(0));app.advance();
  const old=JSON.parse(storage.get(key));
  old.version=3;
  storage.set(key,JSON.stringify(old));
  const migrated=start(storage);
  assert.equal(migrated.xp(),10);
  assert.ok(migrated.view().includes('3.41%'));
  assert.ok(migrated.view().includes('assumed tax rate of 15%'));
  assert.equal((migrated.view().match(/data-act="pick"/g)||[]).length,1);
  migrated.run('explain');assert.ok(migrated.modal().includes('3.41%'));migrated.run('close');
  const resumed=start(storage);
  assert.equal(resumed.view(),migrated.view());
  assert.deepEqual([...resumed.current().saved],[id]);
  resumed.run('nav','review');resumed.run('reviewType','guessed');resumed.run('reviewAll');
  assert.equal(resumed.here(resumed.session()).id,id);
  assert.ok(resumed.view().includes('2027')&&!resumed.view().includes('assumed tax rate'));
  assert.equal((resumed.view().match(/data-act="pick"/g)||[]).length,4);
  assert.equal(resumed.xp(),10);
});

test('moved topics keep old sessions and require an ungraded numerical selection to be made again',()=>{
  const storage=new Map(),key='finch-cfa-v1',app=start(storage);
  app.run('level','caia2');
  const fx=app.bank.find(q=>q.family==='caia2:currency-compounded-return');
  const p=app.current();
  p.topic='cvol';
  p.practice.cvol=app.makeRound([fx.id],'Practice','cvol');
  app.choose(2);
  const old=JSON.parse(storage.get(key));
  old.version=3;
  storage.set(key,JSON.stringify(old));
  const migrated=start(storage);
  assert.equal(migrated.here(migrated.session()).pick,null);
  assert.ok(migrated.view().includes(fx.q));
  const resumed=start(storage);
  assert.equal(resumed.here(resumed.session()).id,fx.id);
  assert.equal(resumed.today(),0);
  assert.ok(!resumed.pool('cvol').some(q=>q.family===fx.family));
  assert.ok(resumed.pool('crisk').some(q=>q.id===fx.id));
});

test('exam format keeps study and test progress independent, with fixed options and correct review',()=>{
 const storage=new Map(), app=start(storage);
 for(const id of [1,'frm1','frm2',2]){
   app.run('level',id);
   const original=app.session();
   app.run('examMode','exam');
   assert.match(app.view(),/Exam format/);
   app.run('examStart',id===2?'sets':'single');
   const r=app.session();
   assert.equal(r.cards.length,id===2?4:10);
   const c=app.here(r),q=app.lookup(c.id);
   assert.deepEqual(Array.from(c.order),Array.from(q.fixed));
   if(id===2)assert.match(app.view(),/Case and exhibits/);
   app.choose(c.order.indexOf(0));app.advance();app.run('explain');app.run('guess',c.id);app.run('close');
   app.run('bookmark');
   const reloaded=start(storage);
   assert.equal(reloaded.here(reloaded.session()).id,c.id);
   assert.ok(reloaded.here(reloaded.session()).graded);
   assert.ok(reloaded.reviewIds('guessed').includes(c.id));
   app.run('nav','tests');app.run('examStart',id===2?'sets':'single');
   assert.equal(app.session().cards.length,id===2?12:20);
   const testIds=app.session().cards.map(c=>c.id);
   if(id!==2)assert.equal(testIds.filter(x=>app.lookup(x).numeric).length,id==='frm1'?11:8);
   app.run('nav','review');app.run('reviewType','guessed');app.run('reviewOne',c.id);
   assert.deepEqual(app.here(app.session()).order,c.order);
   app.run('nav','practice');app.run('examMode','drill');
   assert.strictEqual(app.session(),original);
 }
});

test('all published examples show the checked letter and the exact numeric order',()=>{
 const app=start();
 for(const item of app.examBank){
   for(const id of item.ids){
     const q=app.lookup(id);
     if(q.essay){
       assert.equal(item.data.parts.length,3);
       assert.equal(item.data.parts.reduce((n,p)=>n+p.points,0),12);
       assert.ok(app.examRight(item.data.parts[0]));
       continue;
     }
     const src=item.data.questions?.[q.index]||item.data;
     assert.equal(q.fixed.indexOf(0),'ABCD'.indexOf(src.answer));
     assert.equal(q.choices.length,item.kind.startsWith('F')?4:3);
     if(q.numeric){
       const nums=q.fixed.map(j=>Number(q.choices[j].replace(/[^0-9.-]/g,'')));
       assert.ok(nums.every((x,i)=>Number.isFinite(x)&&(!i||x>nums[i-1])),id);
     }
   }
 }
});

test('CBT drafts survive relaunch and cannot draw justification credit from a wrong selection',()=>{
 const store=new Map();let app=start(store);
 app.run('level',3);
 for(const route of ['pm','wealth','private']){
   app.run('pathway',route);app.run('examMode','exam');app.run('examStart','written');
   const r=app.session(),c=app.here(r),item=app.lookup(c.id).group;
   assert.ok(item.kind==='CR'&&app.view().includes('textarea'));
   assert.doesNotMatch(app.view(),/Guideline answer/);
   app.run('essaySubmit');assert.equal(c.locked,false);
   const part=item.data.parts[0],wrong=app.examSelect(part).find(x=>x!==app.examRight(part));
   app.run('essayChoice',wrong);
   for(const i of ['0','1','2'])app.examInput({dataset:{draft:i},value:'A saved <response> '+i});
   app=start(store);
   assert.match(app.view(),/saved &lt;response&gt;/);
   app.run('essaySubmit');
   assert.match(app.view(),/No justification credit/);
   const saved=app.here(app.session());
   for(const [i,p] of item.data.parts.entries())for(const j of p.rubric_items.keys())app.examInput({dataset:{tick:i+'-'+j},checked:true});
   assert.equal(app.examPoints(saved),12-part.points);
   app.run('essaySubmit');assert.ok(app.session().done);
   app.run('examNew');app.run('examStart','mixed');
   const groups=new Set(app.session().cards.map(c=>app.lookup(c.id).group));
   assert.equal(groups.size,6);
   assert.equal([...groups].filter(g=>g.kind==='CR').length,3);
   assert.equal([...groups].filter(g=>g.topic===route).length,2);
   assert.ok([...groups].every(g=>!app.pathKeys.includes(g.topic)||g.topic===route));
 }
});

test('full papers use unique exercises and every Level III route is balanced across halves',()=>{
 const app=start();
 app.run('nav','tests');
 for(const [id,n] of [[1,180],[2,88],['frm1',100],['frm2',80]]){
   app.run('level',id);app.run('examMode','exam');
   assert.match(app.view(),/Full-length practice/);
   app.run('examStart','paper');
   const r=app.session(),unique=new Set(r.cards.map(c=>c.id));
   assert.equal(unique.size,n);
   assert.equal(r.cards.length,n);
   if(id===2){
     for(let j=0;j<n;j+=4)assert.equal(new Set(r.cards.slice(j,j+4).map(c=>app.lookup(c.id).group)).size,1);
   }
 }
 app.run('level',3);
 for(const route of app.pathKeys){
   app.run('pathway',route);app.run('examMode','exam');app.run('examStart','paper');
   const cards=app.session().cards;
   const groups=Array.from(new Set(cards.map(c=>app.lookup(c.id).group)));
   assert.equal(groups.length,22);
   assert.equal(groups.filter(g=>g.topic===route).length,7);
   assert.equal(groups.filter(g=>g.kind==='CR').length,11);
   assert.equal(groups.filter(g=>g.tier==='Hard').length,4);
   assert.equal(groups.filter(g=>g.tier==='Easy').length,4);
   assert.equal(groups.slice(0,11).filter(g=>g.kind==='CR').length,5);
   assert.ok(groups.every(g=>!app.pathKeys.includes(g.topic)||g.topic===route));
   assert.equal(cards.length,55);
 }
});

test('calculation comparisons respect display order and explanation mode',()=>{
  const app=start();
  let count=0;
  for(const item of app.examBank){
    for(const id of item.ids){
      const q=app.lookup(id);
      if(!q.numeric){
        assert.equal(app.examComparison(q,0),'');
        continue;
      }
      count++;
      const html=app.examComparison(q,1);
      assert.equal(q.work.find(x=>x.right).value,q.choices[0]);
      assert.ok(html.includes('class="calc-right"'));
      assert.ok(html.includes('Your choice</span> <b>'+q.choices[1]+'</b>'));
      assert.equal(q.work.map(x=>x.value).join('|'),q.fixed.map(i=>q.choices[i]).join('|'));
      if(item.kind==='L1')assert.ok(!html.includes('USD-'));
      app.state.mode='Simple';
      assert.equal(app.examComparison(q,0),'');
      app.state.mode='Standard';
    }
  }
  assert.equal(count,235);
});

test('old grades stay with archived IDs while resumed papers and bookmarks survive',()=>{
  const store=new Map();
  let app=start(store);
  app.run('examMode','exam');app.run('examStart','single');
  const old=app.here(app.session()).id,group=app.lookup(old).group.id;
  app.run('bookmark');app.run('pick',0);app.run('advance');
  assert.ok(app.here(app.session()).graded);
  app=start(store,'',`{
    const n=examBank.findIndex(r=>r.id===${JSON.stringify(group)});
    examArchive.push(examBank[n]);
    examBank[n]={...examBank[n],id:'v12-'+examBank[n].id};
  }`);
  assert.equal(app.here(app.session()).id,old);
  assert.ok(app.here(app.session()).graded);
  assert.ok(app.current().saved.includes(old));
  assert.ok(app.current().seen[old]);
  assert.equal(app.current().seen['v12-'+old],undefined);
  assert.ok(app.examPool().some(r=>r.id==='v12-'+group));
  assert.ok(!app.examPool().some(r=>r.id===group));
  assert.match(app.view(),/Earlier edition/);
});
