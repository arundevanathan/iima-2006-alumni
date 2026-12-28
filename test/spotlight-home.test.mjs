import assert from 'node:assert/strict';
import test from 'node:test';
import {fixture,body} from './fixture.mjs';

test('spotlight stories live on their own page, not on home',async()=>{
  const {call,session,sqlite}=fixture();
  sqlite.exec("INSERT INTO reunion_event_access VALUES(1,1),(2,0)");
  const ck=await session(1,'abc1');
  sqlite.exec(`INSERT INTO spotlight_submissions VALUES
    (2,'arts','My first headline',100,'a'),(2,'impact','A <second> line',101,'b'),
    (1,'fitness','My fifth 5K',99,'c'),(2,'other','Retired topic line',102,'d')`);
  assert.doesNotMatch(await body(await call('/',ck)),/My first headline|My fifth 5K|spotlight-feature/);
  const gallery=await body(await call('/spotlight',ck));
  assert.match(gallery,/My first headline/);
  assert.match(gallery,/A &lt;second&gt; line/);
  assert.doesNotMatch(gallery,/Retired topic line/);
  sqlite.exec('UPDATE members SET suspended=1 WHERE id=2');
  assert.equal((await call('/spotlight/2',ck)).status,404);
  const preview=await body(await call('/signin?next=%2Fspotlight'));
  assert.doesNotMatch(preview,/og:title" content="Spotlight Us/);
  assert.doesNotMatch(preview,/My fifth 5K|My first headline/);
});

test('the brand mark is public but only members can download the PDF and topic images',async()=>{
  const {call,session,objects,sqlite}=fixture();
  sqlite.exec("INSERT INTO reunion_event_access VALUES(1,1)");
  const ck=await session(1,'abc1');
  for(const name of ['machate-raho.webp','spotlight-arts.webp','agenda-v2.pdf'])objects.set('machate-raho-2026/'+name,new Uint8Array([1,2,3]));
  assert.equal((await call('/assets/machate-raho.webp')).status,200);
  for(const path of ['/reunion/agenda.pdf','/assets/spotlight-arts.webp']){
    assert.equal((await call(path)).status,303);
    const res=await call(path,ck);
    assert.equal(res.status,200);
    assert.match(res.headers.get('cache-control'),/^private/);
    assert.equal(res.headers.get('content-type'),path.endsWith('.pdf')?'application/pdf':'image/webp');
  }
  assert.equal((await call('/assets/agenda-v2.pdf',ck)).status,404);
});
