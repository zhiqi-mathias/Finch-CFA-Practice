// Run the same scripts as index.html in a fresh browser-like context for each test.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

const source = name => readFileSync(join(__dirname, name), 'utf8');
const scripts = Array.from(source('index.html').matchAll(/<script src="([^"]+)"/g),
  ([, name]) => new vm.Script(source(name), { filename: name }));

function start(storage = new Map(), revision = '') {
  let seed = 1234;
  const math = Object.create(Math);
  math.random = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 2**32;
  const elements = new Map();
  const stub = () => ({
    dataset: {}, showModal() { this.open = true; }, close() { this.open = false; },
    addEventListener() {}, focus() {}, classList: { add() {}, remove() {} },
    getBoundingClientRect: () => ({ bottom: 100 })
  });
  const context = vm.createContext({
    Math: math,
    document: {
      addEventListener() {}, querySelector: sel => sel.startsWith('meta[') ? { content: revision } : stub(), querySelectorAll: () => [],
      getElementById(id) {
        if (!elements.has(id)) elements.set(id, stub());
        return elements.get(id);
      }
    },
    window: { scrollTo() {} }, innerHeight: 900,
    localStorage: { getItem: k => storage.get(k), setItem: (k, v) => storage.set(k, v) },
    setTimeout() {}, clearTimeout() {}
  });
  for (const script of scripts) script.runInContext(context);
  return vm.runInContext(`({
    bank, topicKeys, get state(){return state}, session, current, pool, draw, here, choose, advance, run,
    makeRound, concepts, cases27, restore, pathKeys, score, xp, today, byID, study, change, settings, pathway, reviewIds,
    blueprint, mixCounts, topicLabel, modal: () => dialog.innerHTML,
    view: () => el('workspace').innerHTML
  })`, context);
}

test('questions have three different choices and two explanations', () => {
  const { bank, byID } = start();
  assert.equal(byID.size, bank.length);
  assert.equal(new Set(bank.map(q => q.q)).size, bank.length);
  const templates = new Map();
  for (const q of bank) {
    assert.equal(q.choices.length, 3, q.id);
    assert.equal(new Set(q.choices).size, 3, q.id);
    assert.ok(q.full && q.simple && q.full !== q.simple, q.id);
    assert.doesNotMatch(JSON.stringify(q), /NaN|undefined|Infinity|#|\.\d{7}/);
    if (q.numeric) {
      assert.ok(q.full.includes(q.choices[0]), q.id);
      assert.ok(q.simple.includes(q.choices[0]), q.id);
      templates.set(q.family, 1 + (templates.get(q.family) || 0));
    }
  }
  const sizes = new Set(templates.values());
  if (sizes.size === 1) {
    assert.ok(source('README.md').includes(`${templates.size} templates with ${[...sizes][0]} input combinations each`));
  }
});

test('practice rounds and tests respect topic, level and available questions', () => {
  const app = start();
  for (const level of [1, 2, 3]) {
    app.state.level = level;
    if (level === 3) app.run('pathway', 'all');
    for (const topic of ['all', ...app.topicKeys[level]]) {
      app.current().topic = topic;
      assert.equal(app.session().cards.length, 10);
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
    const items = app.bank.filter(q => !level || q.level===level);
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
