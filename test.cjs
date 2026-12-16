// Run the same scripts as index.html in a fresh browser-like context for each test.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

const source = name => readFileSync(join(__dirname, name), 'utf8');
const scripts = Array.from(source('index.html').matchAll(/<script src="([^"]+)"/g),
  ([, name]) => new vm.Script(source(name), { filename: name }));

function start(storage = new Map()) {
  const elements = new Map();
  const stub = () => ({
    addEventListener() {}, focus() {}, classList: { add() {}, remove() {} },
    getBoundingClientRect: () => ({ bottom: 100 })
  });
  const context = vm.createContext({
    document: {
      addEventListener() {}, querySelector: stub, querySelectorAll: () => [],
      getElementById(id) {
        if (!elements.has(id)) elements.set(id, stub());
        return elements.get(id);
      }
    },
    window: { scrollTo() {} }, innerHeight: 900,
    localStorage: { getItem: k => storage.get(k), setItem: (k, v) => storage.set(k, v) },
    setTimeout, clearTimeout
  });
  for (const script of scripts) script.runInContext(context);
  return vm.runInContext(`({
    bank, topicKeys, state, session, current, pool, draw, here, choose, advance, run,
    score, xp, today, byID, view: () => el('workspace').innerHTML
  })`, context);
}

test('questions have three different choices and two explanations', () => {
  const { bank, byID } = start();
  assert.equal(byID.size, bank.length);
  assert.equal(new Set(bank.map(q => q.q)).size, bank.length);
  assert.ok(bank.length >= 2752);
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
  for (const [id, count] of templates) assert.equal(count, 48, id);
});

test('practice rounds and tests respect topic, level and available questions', () => {
  const app = start();
  for (const level of [1, 2, 3]) {
    app.state.level = level;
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
  app.run('nav', 'tests');
  app.run('size', '10');
  app.run('start');
  for (let i = 0; i < 10; i++) {
    answer(app, i < 6);
    app.advance();
  }
  assert.ok(app.session().done);
  assert.equal(app.score(app.session()), 6);
  assert.equal(app.current().history[0].score, 6);
  app.run('retry');
  assert.equal(app.session().cards.length, 4);
  assert.ok(app.session().cards.every(c => app.current().missed.includes(c.id)));
});
