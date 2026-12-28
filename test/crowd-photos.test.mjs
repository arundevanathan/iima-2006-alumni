import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, body } from './fixture.mjs';
import { finishRun } from '../faces.mjs';
import { CROWD_FACES } from '../crowd-photos.mjs';

function world({skip}={}) {
  const w=fixture({skip}); w.env.FACE_TAGGING='on'; w.env.FACE_TAGGING_2006='on';
  const {sqlite}=w;
  w.post=(id,origin=null)=>sqlite.prepare("INSERT INTO posts(id,author,body,created,origin) VALUES(?,2,'x',1,?)").run(id,origin);
  w.photo=(post,id,faces,status='done')=>{
    w.objects.set('social/'+id,new Uint8Array([7]));
    sqlite.prepare("INSERT INTO uploads VALUES(?,2,?,'image/jpeg',?,'',?,1)").run(id,'social/'+id,'h'+id,post);
    if(status) sqlite.prepare("INSERT INTO face_scans(media,post,status,faces,model,scanned) VALUES(?,?,?,?,'m',1)").run('post/'+id,post,status,faces);
  };
  w.album=(post,cover,order)=>sqlite.prepare("INSERT INTO memory_albums(post,title,cover,photo_order) VALUES(?,'Album',?,?)").run(post,cover,JSON.stringify(order));
  w.showing=post=>sqlite.prepare('SELECT id FROM active_uploads WHERE post=? ORDER BY id').all(post).map(r=>r.id);
  return w;
}
const tag=(w,post,id,origin='manual')=>w.sqlite.prepare("INSERT INTO photo_tags(post,media,kind,target,origin) VALUES(?,?,'person','2',?)").run(post,'post/'+id,origin);

test('a pass takes off untagged crowds and leaves tagged, small and unscanned photos', async()=>{
  const w=world(); w.post('p');
  w.photo('p','crowd',CROWD_FACES); w.photo('p','few',CROWD_FACES-1); w.photo('p','tagged',40); w.photo('p','auto',40);
  w.photo('p','waiting',0,null); w.photo('p','failed',40,'failed'); w.photo('p','skipped',40,'skipped'); w.photo('p','notme',40);
  tag(w,'p','tagged'); tag(w,'p','auto','auto');
  w.sqlite.exec("INSERT INTO face_matches(media,member,post,score,state,created) VALUES('post/notme',2,'p',0.5,'removed',1)");
  await finishRun(w.env);
  assert.deepEqual(w.showing('p'),['auto','failed','few','notme','skipped','tagged','waiting']);
  assert.ok(w.objects.has('social/crowd'));
  assert.equal(w.sqlite.prepare("SELECT count(*) n FROM uploads WHERE id='crowd'").get().n,1);
});

test('nothing is taken off unless tagging is on for everyone, or before the migration', async()=>{
  for(const [all,old] of [['shadow','on'],['on','shadow'],['on','off']]){
    const w=world(); w.env.FACE_TAGGING=all; w.env.FACE_TAGGING_2006=old; w.post('p'); w.photo('p','a',50); w.photo('p','b',1);
    await finishRun(w.env); assert.deepEqual(w.showing('p'),['a','b'],all+old);
  }
  const w=world({skip:['0047_crowd_photos.sql']}); w.post('p'); w.photo('p','a',50); w.photo('p','b',1);
  await finishRun(w.env); assert.deepEqual(w.showing('p'),['a','b']);
});

test('a photo on its own, an imported album, a story photo and a kept photo stay; a memory keeps one photo', async()=>{
  const w=world(); w.post('alone'); w.photo('alone','solo',90);
  w.post('import','yearbook-1'); w.photo('import','i1',90); w.photo('import','i2',90);
  w.post('mix'); for(const id of ['story','kept','plain']) w.photo('mix',id,90);
  w.sqlite.exec("INSERT INTO crowd_photos VALUES('kept','mix',90,'kept',1)");
  w.sqlite.exec("INSERT INTO literary_articles(slug,author,title,deck,category,body,photos,position) VALUES('s',2,'T','','c','[]','[\"story\"]',1)");
  w.post('all'); w.photo('all','x1',90); w.photo('all','x2',90);
  await finishRun(w.env);
  assert.deepEqual(w.showing('alone'),['solo']); assert.deepEqual(w.showing('import'),['i1','i2']);
  assert.deepEqual(w.showing('mix'),['kept','story']); assert.deepEqual(w.showing('all'),['x1']);
});

test('the cover moves to a photo still showing, and Put back returns the photo for good', async()=>{
  const w=world(); w.post('p'); w.photo('p','a',50); w.photo('p','b',1); w.photo('p','c',1); w.album('p','a',['a','c','b']);
  await finishRun(w.env);
  assert.equal(w.sqlite.prepare("SELECT cover FROM memory_albums WHERE post='p'").get().cover,'c');
  w.sqlite.exec("UPDATE memory_albums SET photo_order='[\"c\",\"b\"]'");   // edited since
  const admin=await w.session(1,'aaaa'), member=await w.session(2,'bbbb');
  assert.match(await body(await w.call('/admin/faces',admin)),/Untagged crowd photos taken off \(1\)/);
  assert.equal((await w.call('/admin/crowd-photo/a',admin)).status,200);
  assert.equal((await w.call('/admin/crowd-photo/a',member)).status,404);
  assert.notEqual((await w.call('/admin/faces',member,{action:'crowd-restore',photo:'a'})).status,303);
  assert.deepEqual(w.showing('p'),['b','c']);
  assert.equal((await w.call('/admin/faces',admin,{action:'crowd-restore',photo:'a'})).status,303);
  assert.deepEqual(JSON.parse(w.sqlite.prepare("SELECT photo_order FROM memory_albums WHERE post='p'").get().photo_order),['c','b','a']);
  await finishRun(w.env);
  assert.deepEqual(w.showing('p'),['a','b','c']);
  assert.equal((await w.call('/admin/crowd-photo/a',admin)).status,404);
});

test('the search reads the scans once and never the whole tag table', async()=>{
  const w=world(); const prepare=w.env.DB.prepare; let search;
  w.env.DB.prepare=sql=>{ if(/FROM face_scans s/.test(sql)) search=sql; return prepare(sql); };
  await finishRun(w.env);
  const plan=w.sqlite.prepare('EXPLAIN QUERY PLAN '+search).all(CROWD_FACES).map(r=>r.detail);
  assert.match(plan[0],/^SCAN s\b/);
  for(const table of ['t','m','u','p']) assert.ok(!plan.some(d=>new RegExp('^SCAN '+table+'\\b').test(d)),plan.join('; '));
});
