import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, body } from './fixture.mjs';
import { sweep } from '../faces.mjs';

const GONE='Page unavailable';
async function world(){
  const fx=fixture(); const {sqlite,call,session}=fx;
  const admin=await session(1,'aaaa'), author=await session(2,'bbbb');
  sqlite.exec(`INSERT INTO roster VALUES(3,'Third Person','D3','TP'); INSERT INTO members(id,role,invited) VALUES(3,'member',1)`);
  const other=await session(3,'cccc');
  sqlite.exec(`INSERT INTO posts(id,author,body,created) VALUES('p1',2,'Sunset on the lawns',1);
    INSERT INTO uploads VALUES('u1',2,'social/u1','image/jpeg','h','','p1',1);
    INSERT INTO comments(id,post,author,body,created) VALUES('c1','p1',3,'I remember this',2)`);
  const remove=()=>call('/posts/p1',author,{action:'delete'});
  const undo=(cookie=author)=>call('/posts/p1',cookie,{action:'undo-delete'});
  const moderate=async action=>assert.equal((await call('/admin',admin,{action,target:'p1',reason:'Moderation'})).status,303);
  const hidden=()=>sqlite.prepare("SELECT hidden FROM posts WHERE id='p1'").get().hidden;
  const audit=action=>sqlite.prepare("SELECT actor,target,reason FROM audit WHERE action=?").all(action).map(row=>({...row}));
  const gone=async response=>{assert.equal(response.status,404);assert.equal(await response.text(),GONE);};
  // The author can neither see the deleted page nor undo, and the memory stays hidden.
  const noUndo=async()=>{await gone(await call('/posts/p1',author));await gone(await undo());assert.equal(hidden(),1);assert.deepEqual(audit('undo-delete-memory'),[]);};
  return {...fx,admin,author,other,remove,undo,moderate,hidden,audit,gone,noUndo};
}
const redirected=(response,url='/posts/p1')=>{assert.equal(response.status,303);assert.equal(response.headers.get('location'),url);};

test('TC1 only the author gets Delete memory, behind a confirmation',async()=>{
  const {call,author,other}=await world();
  assert.match(await body(await call('/posts/p1',author)),/<details><summary>Delete memory<\/summary><p>Delete this memory\? Its photos, videos and comments will disappear too\.<\/p><form method="post" action="\/posts\/p1" class="inline"><input type="hidden" name="action" value="delete"><button type="submit">Yes, delete it<\/button>/);
  assert.doesNotMatch(await body(await call('/posts/p1',other)),/Delete memory|Yes, delete it/);
});

test('TC2 delete shows the author a Memory deleted page with Undo and records it',async()=>{
  const {call,author,remove,audit}=await world();
  redirected(await remove());
  const page=await body(await call('/posts/p1',author));
  assert.match(page,/<h1>Memory deleted<\/h1><p role="status">Your memory has been deleted\. Changed your mind\?<\/p>/);
  assert.match(page,/name="action" value="undo-delete"><button type="submit">Undo<\/button>/);
  assert.match(page,/<a href="\/">Home<\/a> · <a href="\/memories">Memories<\/a>/);
  assert.doesNotMatch(page,/Sunset on the lawns/);
  assert.doesNotMatch(await body(await call('/memories',author)),/Sunset on the lawns/);
  assert.deepEqual(audit('delete-memory'),[{actor:2,target:'p1',reason:'Deleted by author'}]);
});

test('TC3 undo restores the memory with its photo and comments',async()=>{
  const {call,other,remove,undo,audit}=await world();
  await remove();
  redirected(await undo());
  const page=await body(await call('/posts/p1',other));
  assert.match(page,/Sunset on the lawns/); assert.match(page,/\/media\/post\/u1/); assert.match(page,/I remember this/);
  assert.match(await body(await call('/memories',other)),/Sunset on the lawns/);
  assert.deepEqual(audit('undo-delete-memory'),[{actor:2,target:'p1',reason:'Undone by author'}]);
});

test('TC4 another member learns nothing and cannot undo',async()=>{
  const {call,other,admin,remove,undo,gone,hidden}=await world();
  await remove();
  for(const cookie of [other,admin]){
    await gone(await call('/posts/p1',cookie)); await gone(await call('/posts/nothing',cookie));
    await gone(await undo(cookie));
  }
  assert.equal(hidden(),1);
});

test('only the author can use a deletion record, even one naming someone else',async()=>{
  const {call,other,remove,undo,gone,hidden,sqlite}=await world();
  await remove();
  sqlite.exec("INSERT INTO audit VALUES('forged',3,'delete-memory','p1','x',9999999999999)");
  await gone(await call('/posts/p1',other)); await gone(await undo(other));
  assert.equal(hidden(),1);
});

test('TC5 an admin hide of a live memory cannot be undone by the author',async()=>{
  const {moderate,noUndo}=await world();
  await moderate('hide-post');
  await noUndo();
});

test('TC6 an admin hide after the author deletes ends the undo',async()=>{
  const {remove,moderate,noUndo}=await world();
  await remove(); await moderate('hide-post');
  await noUndo();
});

test('an admin hide landing while the author deletes is not undoable',async()=>{
  const {env,sqlite,remove,noUndo}=await world();
  const batch=env.DB.batch.bind(env.DB);
  env.DB.batch=async jobs=>{
    env.DB.batch=batch;
    sqlite.exec("UPDATE posts SET hidden=1 WHERE id='p1'; INSERT INTO audit VALUES('h',1,'hide-post','p1','x',1)");
    return batch(jobs);
  };
  redirected(await remove());
  await noUndo();
});

test('TC7 after an admin restore, undo just redirects and records nothing',async()=>{
  const {remove,undo,moderate,hidden,audit,other,gone}=await world();
  await remove(); await moderate('restore-post');
  assert.equal(hidden(),0);
  redirected(await undo());
  await gone(await undo(other));
  assert.deepEqual(audit('undo-delete-memory'),[]);
});

test('TC8 undo twice is harmless, and delete and undo keep working within one millisecond',async t=>{
  const {call,author,remove,undo,audit,hidden}=await world();
  const at=Date.now(); t.mock.method(Date,'now',()=>at);
  await remove(); redirected(await undo()); redirected(await undo());
  assert.equal(audit('undo-delete-memory').length,1);
  redirected(await remove()); assert.equal(hidden(),1);
  assert.match(await body(await call('/posts/p1',author)),/Memory deleted/);
  redirected(await undo()); assert.equal(hidden(),0);
  assert.equal(audit('undo-delete-memory').length,2);
});

test('TC9 a memory hidden without a deletion record stays unavailable',async()=>{
  const {sqlite,noUndo}=await world();
  sqlite.exec("UPDATE posts SET hidden=1 WHERE id='p1'");
  await noUndo();
});

test('TC10 panel requests for a deleted memory stay unavailable',async()=>{
  const {call,author,remove,gone}=await world();
  await remove();
  for(const panel of ['comments','tags','other']) await gone(await call('/posts/p1?panel='+panel,author));
});

test('undo lets face scanning pick the photos up again',async()=>{
  const {env,sqlite,remove,undo}=await world();
  const sent=[];
  env.FACE_TAGGING='shadow';
  env.FACE_JOBS={sendBatch:async jobs=>{sent.push(...jobs.map(job=>job.body));},send:async()=>{}};
  sqlite.exec("INSERT INTO face_scans(media,post,status,faces,model,scanned) VALUES('post/u1','p1','done',0,'m',1)");
  const queued=async()=>{sent.length=0;await sweep(env);return sent.filter(job=>job.type==='media').map(job=>job.media);};
  assert.deepEqual(await queued(),[]);
  await remove(); assert.deepEqual(await queued(),[]);
  await undo(); assert.deepEqual(await queued(),['post/u1']);
});
