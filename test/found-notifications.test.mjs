import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, body } from './fixture.mjs';
import { summarise } from '../faces.mjs';
import { groupFoundAll } from '../views.mjs';

const utc=(...parts)=>Date.UTC(...parts);
const NOON=utc(2027,0,2,6,30);   // 12:00 in India

function world(t,now=NOON){
  const w=fixture(); const {sqlite,env}=w;
  sqlite.exec(`INSERT INTO roster VALUES(3,'Third Person','D3','TP'); INSERT INTO members(id,role,invited) VALUES(3,'member',1)`);
  env.FACE_TAGGING='on';
  w.clock=now;
  t.mock.method(Date,'now',()=>w.clock);
  // D1 runs one batch at a time; the shared fixture would nest transactions if two overlapped.
  const batch=env.DB.batch.bind(env.DB); let queue=Promise.resolve();
  w.beforeBatch=null;
  env.DB.batch=async jobs=>{
    await w.beforeBatch?.();
    const run=queue.then(()=>batch(jobs)); queue=run.catch(()=>{}); return run;
  };
  let n=0;
  w.find=(member,{author=1,id}={})=>{
    n++; id??='m'+n;
    const post='p-'+id;
    sqlite.prepare('INSERT OR IGNORE INTO posts(id,author,body,created) VALUES(?,?,?,?)').run(post,author,'x',n);
    sqlite.prepare("INSERT INTO face_matches(media,member,post,face,score,state,created,notified) VALUES(?,?,?,NULL,0.9,'auto',?,0)").run('post/'+id,member,post,w.clock);
    return {post,anchor:'photo-post-'+id};
  };
  w.notes=(member=2)=>sqlite.prepare("SELECT * FROM notifications WHERE recipient=? AND event_key LIKE 'found-all:%' ORDER BY id").all(member).map(r=>({...r}));
  w.count=note=>Number(note.event_key.split(':')[1]);
  w.unnotified=(member=2)=>sqlite.prepare('SELECT count(*) n FROM face_matches WHERE member=? AND notified=0').get(member).n;
  w.stored=(member,count,created,{read=0,sample=0,key}={})=>Number(sqlite.prepare("INSERT INTO notifications(recipient,actor,kind,post,anchor,event_key,created,is_read,sample) VALUES(?,NULL,'mention','seen','',?,?,?,?)")
    .run(member,key??`found-all:${count}:${Math.random()}`,created,read,sample).lastInsertRowid);
  sqlite.exec("INSERT INTO posts(id,author,body,created) VALUES('seen',1,'x',1)");
  w.like=(member,created,key)=>Number(sqlite.prepare("INSERT INTO notifications(recipient,actor,kind,post,anchor,event_key,created) VALUES(?,1,'like','seen','',?,?)").run(member,key,created).lastInsertRowid);
  return w;
}

test('finds over several summaries in one day stay one unread row with the total', async t=>{
  const w=world(t);
  w.find(2); await summarise(w.env);
  const [first]=w.notes();
  w.clock+=15*60*1000; w.find(2); w.find(2); await summarise(w.env);
  w.clock+=15*60*1000; const latest=w.find(2); await summarise(w.env);
  const notes=w.notes();
  assert.equal(notes.length,1);
  assert.equal(notes[0].id,first.id);
  assert.equal(notes[0].event_key,`found-all:4:${w.clock}`);
  assert.equal(notes[0].created,Math.floor(w.clock/1000));
  assert.deepEqual([notes[0].post,notes[0].anchor,notes[0].is_read],[latest.post,latest.anchor,0]);
  assert.equal(w.unnotified(),0);
});

test('a summary with nothing new leaves the row alone', async t=>{
  const w=world(t);
  w.find(2); await summarise(w.env);
  const before=w.notes();
  w.clock+=15*60*1000; await summarise(w.env);
  assert.deepEqual(w.notes(),before);
});

test('the next India day gets a new row even on the same UTC day', async t=>{
  const w=world(t,utc(2027,0,2,18,20));   // 23:50 in India
  w.find(2); await summarise(w.env);
  w.clock=utc(2027,0,2,18,40);            // 00:10 in India, still 2 January in UTC
  w.find(2); await summarise(w.env);
  assert.deepEqual(w.notes().map(w.count),[1,1]);
});

test('one India day spanning two UTC days stays one row', async t=>{
  const w=world(t,utc(2027,0,2,23,50));   // 05:20 in India
  w.find(2); await summarise(w.env);
  w.clock=utc(2027,0,3,0,10);
  w.find(2); await summarise(w.env);
  assert.deepEqual(w.notes().map(w.count),[2]);
});

test('a row stored for an earlier India day is not added to', async t=>{
  const w=world(t);
  w.find(2); await summarise(w.env);
  w.sqlite.prepare('UPDATE notifications SET created=created-86400 WHERE recipient=2').run();
  w.clock+=1000;
  w.find(2); await summarise(w.env);
  assert.deepEqual(w.notes().map(w.count),[1,1]);
});

test('after the row was read, new finds get a new row', async t=>{
  const w=world(t);
  w.find(2); w.find(2); await summarise(w.env);
  w.sqlite.prepare('UPDATE notifications SET is_read=1').run();
  w.clock+=1000; w.find(2); await summarise(w.env);
  assert.deepEqual(w.notes().map(n=>[w.count(n),n.is_read]),[[2,1],[1,0]]);
});

test('a test (sample) row is never added to', async t=>{
  const w=world(t);
  w.stored(2,9,Math.floor(NOON/1000),{sample:1});
  w.find(2); await summarise(w.env);
  assert.deepEqual(w.notes().map(w.count),[9,1]);
});

test('with two unread rows the newest is added to', async t=>{
  const w=world(t);
  w.stored(2,5,Math.floor(NOON/1000)-100);
  w.stored(2,7,Math.floor(NOON/1000)-200);
  w.find(2); await summarise(w.env);
  assert.deepEqual(w.notes().map(w.count),[6,7]);
});

test('overlapping summaries count each find once', async t=>{
  const w=world(t);
  w.find(2); w.find(2);
  await Promise.all([summarise(w.env),summarise(w.env)]);
  assert.deepEqual(w.notes().map(w.count),[2]);
});

for(const existing of [false,true]) test(`two summaries that both read the finds first count once, ${existing?'adding to a row':'with no row yet'}`, async t=>{
  const w=world(t);
  if(existing){ w.find(2); await summarise(w.env); }
  w.find(2); w.find(2);
  let waiting=0, release; const both=new Promise(resolve=>release=resolve);
  w.beforeBatch=()=>{ if(++waiting===2)release(); return both; };
  await Promise.all([summarise(w.env),summarise(w.env)]);
  assert.equal(waiting,2);
  assert.deepEqual(w.notes().map(w.count),[existing?3:2]);
});

for(const existing of [false,true]) test(`a find arriving between the read and the write is counted, ${existing?'adding to a row':'with no row yet'}`, async t=>{
  const w=world(t);
  if(existing){ w.find(2); await summarise(w.env); }
  w.find(2);
  let late; w.beforeBatch=()=>{ late??=w.find(2); };
  await summarise(w.env);
  const notes=w.notes();
  assert.deepEqual(notes.map(w.count),[existing?3:2]);
  assert.deepEqual([notes[0].post,notes[0].anchor],[late.post,late.anchor]);
  assert.equal(w.unnotified(),0);
});

test('a find for someone not yet listed, arriving mid-run, waits for the next summary', async t=>{
  const w=world(t);
  w.find(2);
  let late=false; w.beforeBatch=()=>{ if(!late){late=true; w.find(3);} };
  await summarise(w.env);
  assert.equal(w.unnotified(3),1);
  await summarise(w.env);
  assert.deepEqual(w.notes(3).map(w.count),[1]);
});

test('a summary overtaken by another one adds no empty card', async t=>{
  const w=world(t);
  w.find(2);
  // Between this run's read and its write, another summary announced the find and the member already read it.
  w.beforeBatch=()=>{ w.sqlite.exec('UPDATE face_matches SET notified=1'); };
  await summarise(w.env);
  assert.deepEqual(w.notes(),[]);
});

test('own uploads are neither counted nor announced', async t=>{
  const w=world(t);
  w.find(2,{author:2}); await summarise(w.env);
  assert.deepEqual(w.notes(),[]); assert.equal(w.unnotified(),0);
  w.find(2); await summarise(w.env);
  const before=w.notes();
  w.clock+=1000; w.find(2,{author:2}); await summarise(w.env);
  assert.deepEqual(w.notes(),before); assert.equal(w.unnotified(),0);
  w.find(2); w.find(2,{author:2}); await summarise(w.env);
  assert.deepEqual(w.notes().map(w.count),[2]);
});

test('two members do not affect each other', async t=>{
  const w=world(t);
  w.find(2); w.find(3); w.find(3); await summarise(w.env);
  w.clock+=1000; w.find(2); await summarise(w.env,2);
  assert.deepEqual(w.notes(2).map(w.count),[2]);
  assert.deepEqual(w.notes(3).map(w.count),[2]);
  w.find(3); await summarise(w.env,3);
  assert.deepEqual(w.notes(2).map(w.count),[2]);
  assert.deepEqual(w.notes(3).map(w.count),[3]);
});

const row=(id,created,extra={})=>({id,created,kind:'mention',is_read:0,sample:0,event_key:`found-all:1:${id}`,post:'p'+id,preview_media:'post/'+id,...extra});

test('groupFoundAll makes one card per India day and keeps the order', ()=>{
  const before=utc(2027,0,2,18,29,59)/1000, after=before+1;   // India midnight
  const input=[
    row(9,after+100,{event_key:'like:1',kind:'like'}),
    row(8,after+50,{event_key:'found-all:2:8',is_read:1}),
    row(7,after+40,{event_key:'comment:1',kind:'comment'}),
    row(6,after,{event_key:'found-all:3:6'}),
    row(5,before,{event_key:'found-all:4:5',is_read:1}),
    row(4,before-10,{event_key:'found:p1'}),
    row(3,before-20,{event_key:'found-all:5:3',is_read:1}),
    row(2,before-30,{event_key:'found-all:9:2',sample:1}),
  ];
  const copy=structuredClone(input), out=groupFoundAll(input);
  assert.deepEqual(input,copy);
  assert.deepEqual(out.map(n=>n.id),[9,8,7,5,4,2]);
  assert.deepEqual([out[1].found_total,out[1].is_read,out[1].post,out[1].preview_media,out[1].created],[5,0,'p8','post/8',after+50]);
  assert.deepEqual([out[3].found_total,out[3].is_read],[9,1]);
  assert.equal(out[0],input[0]);
});

test('the card wording is singular or plural for the combined count', async t=>{
  const w=world(t), cookie=await w.session(2,'bbbb'), at=Math.floor(NOON/1000);
  w.stored(2,1,at-86400);
  w.stored(2,1,at-10); w.stored(2,3,at);
  const html=await body(await w.call('/notifications',cookie));
  assert.match(html,/We found you in 1 photo or video</);
  assert.match(html,/We found you in 4 photos and videos</);
});

test('41 stored rows are one card and one on the bell, and opening it clears only that member’s found-all rows', async t=>{
  const w=world(t), cookie=await w.session(2,'bbbb'), at=Math.floor(NOON/1000);
  const ids=Array.from({length:41},(_,i)=>w.stored(2,2,at-100+i));
  const earlier=w.stored(2,6,at-86400), mine=w.like(2,at-500,'like:mine'), theirs=w.stored(3,1,at);
  const html=await body(await w.call('/notifications',cookie));
  assert.equal(html.match(/We found you in/g).length,2);
  assert.match(html,/We found you in 82 photos and videos</);
  assert.match(html,new RegExp(`/notifications\\?open=${ids.at(-1)}"`));
  assert.match(html,/aria-label="Notifications \(3 unread\)"/);
  const opened=await w.call('/notifications?open='+ids.at(-1),cookie);
  assert.equal(opened.headers.get('location'),'/photos-of-you');
  const unread=w.sqlite.prepare('SELECT id FROM notifications WHERE is_read=0 ORDER BY id').all().map(r=>r.id);
  assert.deepEqual(unread,[mine,theirs].sort((a,b)=>a-b));
  assert.ok(!unread.includes(earlier));
  assert.match(await body(await w.call('/notifications',cookie)),/aria-label="Notifications \(1 unread\)"/);
});

test('opening another kind marks only itself', async t=>{
  const w=world(t), cookie=await w.session(2,'bbbb'), at=Math.floor(NOON/1000);
  w.stored(2,1,at); w.like(2,at,'like:other');
  const opened=w.like(2,at,'like:opened');
  await w.call('/notifications?open='+opened,cookie);
  assert.equal(w.sqlite.prepare('SELECT count(*) n FROM notifications WHERE recipient=2 AND is_read=0').get().n,2);
});

test('repeated rows do not use up the 100 card inbox', async t=>{
  const w=world(t), cookie=await w.session(2,'bbbb'), at=Math.floor(NOON/1000);
  for(let i=0;i<150;i++)w.stored(2,1,at-i);
  for(let i=0;i<120;i++)w.like(2,at-1000-i,'like:'+i);
  const html=await body(await w.call('/notifications',cookie));
  assert.equal(html.match(/class="notification-card/g).length,100);
  assert.match(html,/We found you in 150 photos and videos</);
});

const SECRETS=[/Purple walrus picnic/,/Saffron lighthouse album/,/hiddenpic/];
// Member 2 has a card for `count` finds, pointing at a memory by member 1 that has text, an album title and a photo.
async function secretWorld(t,count){
  const w=world(t), at=Math.floor(NOON/1000);
  w.sqlite.exec(`INSERT INTO topics(id,title,kind) VALUES('tp','Made up topic','event');
    INSERT INTO posts(id,author,topic,body,created) VALUES('secret',1,'tp','Purple walrus picnic',5);
    INSERT INTO uploads VALUES('hiddenpic',1,'social/hiddenpic','image/jpeg','hh','','secret',1);
    INSERT INTO memory_albums VALUES('secret','Saffron lighthouse album','hiddenpic','["hiddenpic"]')`);
  const id=w.stored(2,count,at);
  w.sqlite.prepare("UPDATE notifications SET post='secret',anchor='photo-post-hiddenpic' WHERE id=?").run(id);
  w.admin=await w.session(1,'aaaa'); w.cookie=await w.session(2,'bbbb');
  w.inbox=async()=>body(await w.call('/notifications',w.cookie));
  w.id=id;
  return w;
}
const HIDE={
  'deleted by its author':w=>w.call('/posts/secret',w.admin,{action:'delete'}),
  'hidden by an admin':w=>w.call('/admin',w.admin,{action:'hide-post',target:'secret',reason:'test'}),
  'in a hidden topic':w=>w.call('/admin',w.admin,{action:'hide-topic',target:'tp',reason:'test'}),
};

for(const [how,hide] of Object.entries(HIDE)) test(`a card for several finds outlives its newest memory ${how}, showing nothing from it`, async t=>{
  const w=await secretWorld(t,4);
  const before=await w.inbox();
  for(const secret of SECRETS)assert.match(before,secret);
  assert.ok((await hide(w)).status<400);
  assert.ok(w.sqlite.prepare("SELECT 1 FROM posts p LEFT JOIN topics t ON t.id=p.topic WHERE p.id='secret' AND (p.hidden=1 OR t.hidden=1)").get(),'the memory is hidden');
  const html=await w.inbox();
  assert.match(html,/We found you in 4 photos and videos</);
  assert.match(html,/aria-label="Notifications \(1 unread\)"/);
  for(const secret of SECRETS)assert.doesNotMatch(html,secret);
  const opened=await w.call('/notifications?open='+w.id,w.cookie);
  assert.equal(opened.headers.get('location'),'/photos-of-you');
  assert.equal(w.sqlite.prepare('SELECT is_read FROM notifications WHERE id=?').get(w.id).is_read,1);
});

test('a card for one find disappears with its memory', async t=>{
  const w=await secretWorld(t,1);
  await HIDE['deleted by its author'](w);
  const html=await w.inbox();
  assert.doesNotMatch(html,/We found you/);
  assert.match(html,/aria-label="Notifications"/);
  assert.equal((await w.call('/notifications?open='+w.id,w.cookie)).status,404);
});

test('a card for several finds with no memory stays and shows no photo; one for a single find does not', async t=>{
  const w=await secretWorld(t,4);
  w.sqlite.exec('UPDATE notifications SET post=NULL');
  const html=await w.inbox();
  assert.match(html,/We found you in 4 photos and videos</);
  assert.doesNotMatch(html,/hiddenpic/);
  w.sqlite.exec("UPDATE notifications SET event_key='found-all:1:9'");
  assert.doesNotMatch(await w.inbox(),/We found you/);
});

test('other kinds still disappear with a hidden memory', async t=>{
  const w=await secretWorld(t,4);
  w.sqlite.exec("DELETE FROM notifications; INSERT INTO notifications(recipient,actor,kind,post,anchor,event_key) VALUES(2,1,'like','secret','','like:secret:1'),(2,1,'mention','secret','photo-post-hiddenpic','mention:secret:x')");
  assert.match(await w.inbox(),/aria-label="Notifications \(2 unread\)"/);
  await HIDE['hidden by an admin'](w);
  const html=await w.inbox();
  assert.match(html,/No notifications yet/);
  assert.match(html,/aria-label="Notifications"/);
});
