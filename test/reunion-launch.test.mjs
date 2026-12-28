import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture,body} from './fixture.mjs';

const review='/reunion/review',launch=review+'/launch';
async function setup(){
  const app=fixture();
  // The host is a regular member and the non-host is a site administrator.
  app.sqlite.exec('INSERT INTO reunion_event_access VALUES(2,1)');
  const host=await app.session(2,'def03'),other=await app.session(1,'def01');
  const read=async(path,ck=host)=>body(await app.call(path,ck));
  const submit=(section,fields={},ck=host)=>app.call(launch,ck,{section,confirm:'yes',...fields});
  return {...app,read,submit,host,other};
}

test('one host-only review link shows populated screens and requires explicit launch confirmation',async()=>{
  const {read,call,submit,host,other,sqlite}=await setup();
  for(const path of [review,launch+'?section=spotlight','/poty/demo?step=host','/poty/demo.js','/spotlight/sample/impact']){
    assert.equal((await call(path)).status,303);
    assert.equal((await call(path,other)).status,404);
    assert.equal((await call(path,host)).status,200);
  }
  assert.equal((await call(review)).headers.get('location'),'/signin?next=%2Freunion%2Freview');
  const page=await read(review);
  assert.match(page,/61 sample votes cast/);
  assert.match(page,/step=host/);
  assert.doesNotMatch(page,/wa\.me/);
  assert.equal(page.match(/Reset test data &amp; go live/g).length,2);
  assert.match(await read('/poty/demo?step=host'),/17 nominations/);
  assert.match(await read('/poty/demo?step=vote'),/61 votes cast/);
  assert.match(await read('/poty/demo?step=reveal'),/28 votes/);
  assert.equal((await submit('spotlight',{},other)).status,404);
  assert.equal((await submit('spotlight',{confirm:''})).status,400);
  assert.equal((await submit('both')).status,404);
  assert.match(await read(launch+'?section=poty'),/17 individual or pair awards/);
  assert.equal(sqlite.prepare('SELECT count(*) n FROM reunion_launch').get().n,0);
});

test('independent one-shot launches never erase subsequent batch posts or votes',async()=>{
  const {read,call,submit,host,other,sqlite}=await setup();
  sqlite.exec(`INSERT INTO spotlight_submissions VALUES (2,'arts','Trial story',1,'old');
    INSERT INTO poty_nominations VALUES(1,2,'2','Test nomination');
    INSERT INTO poty_votes VALUES(1,2,'2');
    UPDATE poty_awards SET title='Test title edit',phase='revealed',finalists='[{"key":"2","label":"Example"}]' WHERE id=1;
    UPDATE poty_awards SET phase='archived' WHERE id=2`);
  assert.match(await read(launch+'?section=spotlight'),/1 trial submission/);
  assert.equal((await submit('spotlight')).status,303);
  assert.match(await read(review),/wa\.me/);
  assert.match(await read('/spotlight',other),/name="audience" value="batch"/);
  assert.doesNotMatch(await read('/spotlight',host),/Trial story|Test spotlight/);
  assert.equal((await call('/spotlight/sample/arts',host)).status,404);
  assert.equal((await call('/poty',other)).status,404);
  for(const path of ['/','/reunion','/people']){
    const page=await read(path,other);
    if(path==='/reunion')assert.match(page,/href="\/spotlight"/);
    assert.doesNotMatch(page,/href="\/poty|href="\/reunion\/review/);
  }
  assert.match(await read(launch+'?section=poty'),/1 trial nomination and 1 trial vote/);
  const story={audience:'batch',action:'save',revision:'',topic:'impact',line:'A live story'};
  assert.equal((await call('/spotlight/submission',other,story)).status,303);
  await submit('spotlight');
  await submit('poty',{open:'yes'});
  const db=q=>sqlite.prepare(q).get();
  assert.equal(db("SELECT phase FROM poty_awards WHERE id=2").phase,'archived');
  assert.equal(db("SELECT count(*) n FROM poty_awards WHERE phase='nominations'").n,16);
  const award=db('SELECT * FROM poty_awards WHERE id=1');
  assert.equal(award.title,'Test title edit');
  assert.equal(award.finalists,'[]');
  assert.equal(db('SELECT count(*) n FROM poty_votes').n,0);
  assert.equal(db('SELECT count(*) n FROM poty_nominations').n,0);
  assert.match(await read('/spotlight',other),/A live story/);
  const ballot=await read('/poty',other);
  assert.match(ballot,/Submit nomination/);
  assert.doesNotMatch(ballot,/organisers|organiser access|\/poty\/host|\/poty\/demo|Test nomination/i);
  assert.equal((await call('/poty/demo.js',host)).status,404);
  assert.equal((await call('/poty/demo',host)).status,404);
  assert.equal((await call('/poty/host',other)).status,404);
  assert.equal((await call('/spotlight/admin',other)).status,404);
  const nom={action:'nominate',id:1,version:award.version,first:2};
  await call('/poty/action',host,nom);
  assert.equal(db('SELECT count(*) n FROM poty_nominations').n,0);
  await call('/poty/action',other,{...nom,audience:'batch'});
  sqlite.exec("INSERT INTO poty_votes VALUES(1,2,'1')");
  await submit('poty');
  assert.equal(db('SELECT count(*) n FROM poty_votes').n,1);
  assert.equal(db('SELECT count(*) n FROM poty_nominations').n,1);
  assert.equal(db('SELECT count(*) n FROM reunion_launch').n,2);
  assert.doesNotMatch(await read(review),/Reset test data|example|sample votes/i);
});

test('POTY can go first with nominations left for later and failed resets roll back atomically',async()=>{
  const {read,submit,other,call,sqlite}=await setup();
  sqlite.exec(`INSERT INTO poty_votes VALUES(1,2,'2');
    CREATE TRIGGER simulate_failure BEFORE UPDATE ON poty_awards BEGIN SELECT RAISE(ABORT,'test'); END`);
  assert.equal((await submit('poty')).status,500);
  assert.equal(sqlite.prepare('SELECT count(*) n FROM poty_votes').get().n,1);
  assert.equal((await call('/poty',other)).status,404);
  sqlite.exec('DROP TRIGGER simulate_failure');
  await submit('poty');
  assert.equal((await call('/spotlight',other)).status,404);
  assert.doesNotMatch(await read('/',other),/href="\/spotlight/);
  assert.match(await read('/poty',other),/Each vote lasts 60 seconds/);
  assert.match(await read('/signin?next=%2Fpoty',null),/og:title" content="POTY Awards/);
  assert.doesNotMatch(await read('/signin?next=%2Fspotlight',null),/og:title" content="Spotlight Us/);
});
