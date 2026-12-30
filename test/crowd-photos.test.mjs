import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, body } from './fixture.mjs';
import { finishRun } from '../faces.mjs';

function world() {
  const w=fixture(); w.env.FACE_TAGGING='on'; w.env.FACE_TAGGING_2006='on';
  w.sqlite.exec("INSERT INTO posts(id,author,body,created) VALUES('p',2,'x',1)");
  for(const id of ['a','b','c']){
    w.objects.set('social/'+id,new Uint8Array([7]));
    w.sqlite.prepare("INSERT INTO uploads VALUES(?,2,?,'image/jpeg',?,'','p',1)").run(id,'social/'+id,'h'+id);
    w.sqlite.prepare("INSERT INTO face_scans(media,post,status,faces,model,scanned) VALUES(?,'p','done',50,'m',1)").run('post/'+id);
  }
  w.showing=()=>w.sqlite.prepare("SELECT id FROM active_uploads WHERE post='p' ORDER BY id").all().map(r=>r.id);
  return w;
}

test('a tagging pass hides no group shots', async()=>{
  const w=world();
  await finishRun(w.env);
  assert.deepEqual(w.showing(),['a','b','c']);
  assert.equal(w.sqlite.prepare('SELECT count(*) n FROM crowd_photos').get().n,0);
});

test('a photo hidden earlier stays hidden until an admin puts it back', async()=>{
  const w=world();
  w.sqlite.exec(`INSERT INTO removed_album_photos VALUES('a',1); INSERT INTO crowd_photos VALUES('a','p',50,'removed',1);
    INSERT INTO memory_albums(post,title,cover,photo_order) VALUES('p','Album','c','["c","b"]')`);
  await finishRun(w.env);
  assert.deepEqual(w.showing(),['b','c']);
  const admin=await w.session(1,'aaaa'), member=await w.session(2,'bbbb');
  assert.match(await body(await w.call('/admin/faces',admin)),/Untagged crowd photos taken off \(1\)/);
  assert.equal((await w.call('/admin/crowd-photo/a',admin)).status,200);
  assert.equal((await w.call('/admin/crowd-photo/a',member)).status,404);
  assert.notEqual((await w.call('/admin/faces',member,{action:'crowd-restore',photo:'a'})).status,303);
  assert.equal((await w.call('/admin/faces',admin,{action:'crowd-restore',photo:'a'})).status,303);
  assert.deepEqual(JSON.parse(w.sqlite.prepare("SELECT photo_order FROM memory_albums WHERE post='p'").get().photo_order),['c','b','a']);
  assert.deepEqual(w.showing(),['a','b','c']);
  assert.equal((await w.call('/admin/crowd-photo/a',admin)).status,404);
});
