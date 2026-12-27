import assert from 'node:assert/strict';
import test from 'node:test';
import { fixture } from './fixture.mjs';
import { potyAction, potyModel } from '../poty.mjs';

function setup() {
  const { env, sqlite } = fixture();
  const statement = (sql, args) => env.DB.prepare(sql).bind(...args);
  const query = {
    one: (sql, ...args) => statement(sql, args).first(),
    all: async (sql, ...args) => (await statement(sql, args).all()).results,
    run: (sql, ...args) => statement(sql, args).run(),
  };
  const host = { ...query, view: 'host', host: true, me: 1, focus: 0 };
  const first = { ...host, view: 'play' };
  const second = { ...first, host: false, me: 2 };
  const stage = { ...host, view: 'stage', host: false, me: null };
  return { host, first, second, stage, sqlite };
}

async function award(ctx, id) {
  const model = await potyModel({ ...ctx, focus: id });
  const current = model.awards.find(item => item.id === id);
  assert.ok(current, `Award ${id} is missing from ${ctx.view}`);
  return current;
}

async function act(ctx, id, action, fields = {}, { ok = true, version } = {}) {
  version ??= (await award(ctx, id)).version;
  const form = new FormData();
  for (const [name, value] of Object.entries({ action, id, version, ...fields })) {
    for (const entry of Array.isArray(value) ? value : [value]) form.append(name, entry);
  }
  const result = await potyAction(ctx, form);
  assert.equal(result.ok, ok, `${action} on award ${id}: ${result.notice}`);
  return result;
}

const phase = (ctx, id, next, fields, options) =>
  act(ctx, id, 'phase', { next, ...fields }, options);
const rejected = { ok: false };
const candidates = (current) =>
  current.candidates.filter(candidate => candidate.nominations > 0);

function verifyHiddenVotes(current) {
  for (const candidate of current.candidates) {
    assert.ok(candidate.votes == null || candidate.votes === 0);
    assert.ok(!candidate.winner);
    assert.ok(!Object.hasOwn(candidate, 'voters'));
  }
}

test('nominations can be corrected or withdrawn and unordered pairs pool support', async () => {
  const { host, first, second } = setup();
  const { awards } = await potyModel(host);
  assert.equal(awards.length, 20);
  assert.ok(awards.every(item => item.phase === 'draft'));
  const pair = awards.find(item => item.kind === 'pair');
  assert.ok(pair, 'The seed includes a pair award');

  await phase(host, pair.id, 'nominations');
  await act(first, pair.id, 'nominate', { first: 1, second: 1 }, rejected);
  await act(first, pair.id, 'nominate', { first: 1, second: 999999 }, rejected);
  await act(first, pair.id, 'nominate', { first: 1, second: 2, reason: 'x'.repeat(161) }, rejected);
  await act(first, pair.id, 'nominate', { first: 1, second: 2, reason: 'Always teamed up' });
  await act(first, pair.id, 'nominate', { first: 1, second: 2, reason: 'Hosted the quiz' });
  await act(second, pair.id, 'nominate', { first: 2, second: 1 });
  let current = candidates(await award(host, pair.id));
  assert.equal(current.length, 1);
  assert.equal(current[0].nominations, 2);
  assert.match(JSON.stringify(current[0].reasons), /Hosted the quiz/);
  assert.doesNotMatch(JSON.stringify(current[0].reasons), /Always teamed up/);

  await act(first, pair.id, 'withdraw');
  current = candidates(await award(host, pair.id));
  assert.equal(current.length, 1);
  assert.equal(current[0].nominations, 1);
  assert.doesNotMatch(JSON.stringify(current[0].reasons), /Hosted the quiz/);
});

test('only the host can run a poll and the stage hides ballots until a shared result is revealed', async () => {
  const { host, first, second, stage } = setup();
  const { awards } = await potyModel(host);
  const [main, other] = awards.filter(item => item.kind === 'single');
  assert.ok(main && other, 'The seed includes at least two individual polls');

  await phase(second, main.id, 'nominations', {}, { ...rejected, version: main.version });
  assert.equal((await award(host, main.id)).phase, 'draft');
  await phase(host, main.id, 'nominations');
  await phase(host, other.id, 'nominations');
  await phase(host, main.id, 'shortlist', {}, { ...rejected, version: main.version });
  assert.equal((await award(host, main.id)).phase, 'nominations');

  for (const item of [main, other]) {
    await act(first, item.id, 'nominate', { first: 1 });
    await act(second, item.id, 'nominate', { first: 2 });
    await phase(host, item.id, 'shortlist');
    await act(second, item.id, 'nominate', { first: 1 }, { ...rejected, version: (await award(host, item.id)).version });
  }
  const [firstPick, secondPick] = candidates(await award(host, main.id)).map(candidate => candidate.key);
  await phase(host, main.id, 'voting', { pick: [firstPick] }, rejected);
  await phase(host, main.id, 'voting', { pick: [firstPick, 'missing-candidate'] }, rejected);
  await phase(host, main.id, 'voting', { pick: [firstPick, secondPick] });
  const otherPicks = candidates(await award(host, other.id)).map(candidate => candidate.key);
  await phase(host, other.id, 'voting', { pick: otherPicks }, rejected);
  assert.equal((await award(host, other.id)).phase, 'shortlist');

  await act(first, main.id, 'vote', { key: 'missing-candidate' }, rejected);
  await act(first, main.id, 'vote', { key: firstPick });
  await act(second, main.id, 'vote', { key: firstPick });
  await act(second, main.id, 'vote', { key: secondPick });
  verifyHiddenVotes(await award(stage, main.id));
  await phase(host, main.id, 'closed');
  await act(first, main.id, 'vote', { key: secondPick }, { ...rejected, version: (await award(host, main.id)).version });
  verifyHiddenVotes(await award(stage, main.id));

  await phase(host, main.id, 'revealed');
  const result = await award(stage, main.id);
  assert.equal(result.phase, 'revealed');
  assert.deepEqual(
    result.candidates.filter(candidate => candidate.winner).map(candidate => candidate.key).sort(),
    [firstPick, secondPick].sort(),
  );
  assert.ok(result.candidates.filter(candidate => candidate.winner).every(candidate => candidate.votes === 1));
  assert.ok(result.candidates.every(candidate => !Object.hasOwn(candidate, 'voters')));
  await phase(host, other.id, 'voting', { pick: otherPicks });
});

test('the host freezes calculation awards and supplies a valid section choice', async () => {
  const { host, stage, sqlite } = setup();
  const { awards } = await potyModel(host);
  const count = awards.find(item => item.kind === 'dorm_count');
  const percent = awards.find(item => item.kind === 'dorm_pct');
  const section = awards.find(item => item.kind === 'section');
  assert.ok(count && percent && section);

  sqlite.exec("INSERT INTO reunion_tracker(member,status) VALUES(1,'attending'),(2,'declined')");
  for (const item of [count, percent]) {
    await phase(host, item.id, 'closed');
    assert.equal((await award(host, item.id)).phase, 'closed');
  }
  sqlite.exec("UPDATE reunion_tracker SET status=CASE member WHEN 1 THEN 'declined' ELSE 'attending' END");
  for (const item of [count, percent]) {
    await phase(host, item.id, 'revealed');
    const winners = (await award(stage, item.id)).candidates.filter(candidate => candidate.winner);
    assert.deepEqual(winners.map(candidate => candidate.key), ['D1']);
  }
  await phase(host, section.id, 'closed', {}, rejected);
  await phase(host, section.id, 'closed', { section: 'E' }, rejected);
  await phase(host, section.id, 'closed', { section: 'A' });
  const frozen = await award(host, section.id);
  assert.equal(frozen.phase, 'closed');
  assert.equal(frozen.choice, 'A');
});

test('the host can manage drafts and bulk open only nomination awards', async () => {
  const { host, second } = setup();
  const { awards, groups } = await potyModel(host);
  const draft = { title: 'Reunion Trivia Host', kind: 'single', group: groups[0], description: 'Ran the quiz.' };
  await act(second, 0, 'create', draft, { ...rejected, version: 0 });
  const { id } = await act(host, 0, 'create', draft, { version: 0 });
  const created = await award(host, id);
  assert.equal(created.phase, 'draft');
  assert.equal(created.title, draft.title);
  assert.ok(!(await potyModel(second)).awards.some(item => item.id === id));
  await act(host, 0, 'create', { ...draft, title: draft.title.toUpperCase() }, { ...rejected, version: 0 });

  const edited = { ...draft, title: 'Reunion Trivia Duo', kind: 'pair', group: groups[1] };
  await act(host, id, 'edit', edited);
  const updated = await award(host, id);
  assert.equal(updated.title, edited.title);
  assert.equal(updated.kind, edited.kind);
  assert.equal(updated.group, edited.group);
  await act(host, id, 'archive', {}, { ...rejected, version: created.version });
  await act(host, id, 'archive');
  assert.ok(!(await potyModel(host)).awards.some(item => item.id === id));

  await act(second, 0, 'openAll', {}, { ...rejected, version: 0 });
  assert.ok((await potyModel(host)).awards.every(item => item.phase === 'draft'));
  await act(host, 0, 'openAll', {}, { version: 0 });
  const after = (await potyModel(host)).awards;
  assert.equal(after.length, awards.length);
  for (const item of after) {
    assert.equal(item.phase, ['single', 'pair'].includes(item.kind) ? 'nominations' : 'draft');
  }
  const live = after.find(item => item.phase === 'nominations');
  await act(host, live.id, 'edit', edited, rejected);
  await act(host, live.id, 'archive', {}, rejected);
  await act(host, 0, 'openAll', {}, { ...rejected, version: 0 });
});

test('a host can preload a private slate, launch without losing it and start one timed round',async()=>{
  const {host,second,stage,sqlite}=setup();
  await act(second,1,'prepare',{first:1},{ok:false,version:1});
  await act(host,1,'prepare',{first:1});
  await act(host,1,'prepare',{first:1},rejected);
  await act(host,1,'start',{},rejected);
  await act(host,1,'prepare',{first:9},rejected);
  await act(host,1,'prepare',{first:2});
  await act(host,1,'edit',{group:'Batch Jodis',kind:'pair',title:'Changed'},rejected);
  await act(host,1,'unprepare',{key:'2'});
  assert.deepEqual((await award(host,1)).prepared.map(p=>p.key),['1']);
  await act(host,1,'prepare',{first:2});
  await act(host,5,'prepare',{first:2,second:1});
  await act(host,5,'prepare',{first:1,second:2},rejected);
  await act(host,5,'prepare',{first:2,second:2},rejected);
  assert.deepEqual((await award(host,5)).prepared.map(p=>p.key),['1:2']);
  await act(host,0,'openAll',{},{version:0});
  assert.equal((await award(host,1)).phase,'draft');
  assert.equal((await potyModel(second)).awards.some(a=>a.id===1),false);
  await act(host,1,'start');
  await act(second,1,'vote',{key:2});
  sqlite.exec("INSERT INTO reunion_launch VALUES('poty',1,10,1)");
  host.live=true;
  assert.equal((await award(host,1)).phase,'draft');
  assert.equal((await award(host,2)).phase,'nominations');
  assert.equal((await award(host,1)).prepared.length,2);
  await act(host,1,'start');
  const poll=await award(second,1);
  assert.equal(poll.total,0);
  assert.ok(poll.remaining>55 && poll.remaining<=60);
  assert.deepEqual(poll.prepared,[]);
  await act(second,1,'vote',{key:1});
  sqlite.exec("UPDATE poty_awards SET updated=updated-61000 WHERE id=1");
  // Even without a poller, a ballot reaching the DB after the deadline is rejected.
  await act(second,1,'vote',{key:2},{ok:false,version:poll.version});
  assert.equal(sqlite.prepare('SELECT candidate FROM poty_votes WHERE award=1').get().candidate,'1');
  const sealed=await award(stage,1);
  assert.equal(sealed.phase,'closed');
  verifyHiddenVotes(sealed);
  await act(host,1,'restart',{},rejected);
  await phase(host,1,'revealed');
  assert.equal((await award(stage,1)).candidates.find(c=>c.winner).key,'1');
});

test('an expired empty poll can restart, with one active award at a time',async()=>{
  const {host,sqlite}=setup();
  for(const id of [1,2])for(const first of [1,2])await act(host,id,'prepare',{first});
  await act(host,1,'start');
  await act(host,2,'start',{},rejected);
  sqlite.exec('UPDATE poty_awards SET updated=updated-61000 WHERE id=1');
  await phase(host,1,'revealed',{},rejected);
  await act(host,1,'restart');
  assert.equal((await award(host,1)).phase,'voting');
  await phase(host,1,'shortlist');
  assert.equal((await award(host,1)).phase,'draft');
  await act(host,2,'start');
});

test('a preloaded group shares a pair ballot through launch, restart and reveal',async()=>{
  const {host,second,stage,sqlite}=setup();
  const key='group:The Test Group';
  await act(host,5,'prepare',{first:1,second:2});
  sqlite.prepare("UPDATE poty_awards SET prepared=json_insert(prepared,'$[#]',?) WHERE id=5").run(key);
  assert.deepEqual((await award(host,5)).prepared.map(p=>p.label),['Test Admin & Test Classmate','The Test Group']);
  sqlite.exec("INSERT INTO reunion_launch VALUES('poty',1,10,1)");
  host.live=true;
  await act(host,5,'start');
  sqlite.exec('UPDATE poty_awards SET updated=updated-61000 WHERE id=5');
  await act(host,5,'restart');
  assert.equal((await award(second,5)).candidates[1].label,'The Test Group');
  await act(second,5,'vote',{key:'group:Unlisted'},rejected);
  await act(second,5,'vote',{key});
  await phase(host,5,'closed');
  await phase(host,5,'revealed');
  assert.equal((await award(stage,5)).candidates.find(c=>c.winner).label,'The Test Group');
});


test('early nominations extend the ballot and votes carry over once into the timed round',async()=>{
  const {host,first,second,stage,sqlite}=setup();
  sqlite.exec("INSERT INTO roster VALUES(333,'Third Classmate','D3','Three')");
  for(const id of [1,2])for(const person of [1,2])await act(host,id,'prepare',{first:person});
  sqlite.exec("INSERT INTO reunion_launch VALUES('poty',1,10,0); UPDATE poty_awards SET phase='shortlist' WHERE id IN (1,2)");
  for(const ctx of [host,first,second,stage])ctx.live=true;
  const a=await award(first,1);
  assert.equal(a.phase,'early');
  assert.equal(a.candidates.length,2);
  await act(second,1,'vote',{key:999},rejected);
  await act(first,1,'nominate',{first:1},rejected);
  await act(first,1,'nominate',{first:333});
  await act(second,1,'nominate',{first:333},rejected);
  await act(first,1,'withdraw',{},rejected);
  await phase(host,1,'voting',{pick:['1','2']},rejected);
  assert.equal((await award(second,1)).candidates.length,3);
  assert.equal((await award(second,1)).mine,null);
  await act(second,1,'vote',{key:333});
  await act(first,1,'vote',{key:1});
  await act(first,1,'vote',{key:2});
  assert.equal((await award(host,1)).total,2);
  verifyHiddenVotes(await award(host,1));
  await act(host,1,'start');
  await act(host,2,'start',{},rejected);
  await act(second,2,'vote',{key:1});
  await act(first,1,'nominate',{first:333},rejected);
  assert.equal((await award(second,1)).choice,'333');
  await act(first,1,'vote',{key:333});
  sqlite.exec('UPDATE poty_awards SET updated=updated-61000 WHERE id=1');
  assert.equal((await award(host,1)).phase,'closed');
  await act(first,1,'vote',{key:1},rejected);
  await phase(host,1,'revealed');
  const result=await award(stage,1);
  assert.equal(result.total,2);
  assert.equal(result.candidates.find(c=>c.winner).key,'333');
});

test('pair nominations deduplicate reversed pairs and preserve group and early votes',async()=>{
  const {host,first,second,sqlite}=setup();
  sqlite.exec("INSERT INTO roster VALUES(333,'Third Classmate','D3','Three')");
  sqlite.prepare("UPDATE poty_awards SET phase='shortlist',prepared=? WHERE id=5").run(JSON.stringify(['1:2','group:Test Group']));
  await act(first,5,'nominate',{first:2,second:1},rejected);
  await act(first,5,'nominate',{first:333,second:2});
  await act(second,5,'nominate',{first:2,second:333},rejected);
  await act(first,5,'nominate',{first:333,second:1},rejected);
  await act(first,5,'vote',{key:'group:Test Group'});
  await act(second,5,'vote',{key:'2:333'});
  await act(host,5,'start');
  const live=await award(first,5);
  assert.equal(live.total,2);
  assert.deepEqual(live.candidates.map(c=>c.key),['1:2','group:Test Group','2:333']);
});

test('a phone waits for the projector reveal, then gets the same winner',async()=>{
  const {host,second,stage,sqlite}=setup();
  for (const first of [1,2]) await act(host,1,'prepare',{first});
  await act(host,1,'start');
  await act(second,1,'vote',{key:2});
  await phase(host,1,'closed');
  await phase(host,1,'revealed');
  const waiting=await award(second,1);
  assert.ok(waiting.hold>0);
  verifyHiddenVotes(waiting);
  assert.equal((await award(stage,1)).candidates.find(c=>c.winner).key,'2');
  sqlite.exec('UPDATE poty_awards SET updated=updated-12000 WHERE id=1');
  const shown=await award(second,1);
  assert.equal(shown.hold,0);
  assert.equal(shown.candidates.find(c=>c.winner).key,'2');
});

test('host can introduce nominees before the clock without disturbing early votes', async () => {
  const { host, second, stage, sqlite } = setup();
  for (const id of [1, 2]) for (const first of [1, 2]) await act(host, id, 'prepare', { first });
  sqlite.exec("UPDATE poty_awards SET phase='shortlist' WHERE id IN (1,2)");
  await act(second, 1, 'vote', { key: 1 });
  await act(second, 1, 'present', {}, rejected);
  await act(host, 1, 'present');
  const m = await potyModel(stage);
  assert.equal(m.focus, 1);
  const a = m.awards.find(b => b.id === 1);
  assert.equal(a.presenting, true);
  assert.equal(a.remaining, null);
  assert.equal(a.candidates.length, 2);
  assert.equal(a.total, 1);
  verifyHiddenVotes(a);
  await act(host, 1, 'start');
  await act(host, 2, 'present', {}, rejected);
  assert.equal((await award(second, 1)).choice, '1');
});
