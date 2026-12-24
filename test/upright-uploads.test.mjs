// New photos are checked for rotation, and turned upright, by the same 15-minute batch that looks for faces.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.mjs';
import { handleQueue, refreshRefs, scanPhoto, sweep, vectorBytes } from '../faces.mjs';
import { jpegOrientation } from '../image-orientation.mjs';

const scan=[255,218,0,2,11,22,255,217];
const jpeg=o=>Uint8Array.of(255,216,...(o===1?[]:jpegOrientation(o)),...scan);
const face=Buffer.from(vectorBytes(new Float32Array(512).fill(1/Math.sqrt(512)))).toString('base64');

// answer: what the detector says about the photo; seen: every request the face service got, with the bytes sent.
function world(answer) {
  const fx=fixture(), {env,objects,sqlite}=fx;
  Object.assign(fx,{answer,seen:[]});
  env.FACE_TAGGING='on';
  env.MEDIA.head=async key=>objects.has(key)?{key}:null;
  env.FACES={idFromName:n=>n,get:()=>({fetch:async(url,init)=>{
    const path=new URL(url).pathname; fx.seen.push({path,url,bytes:new Uint8Array(init.body)});
    if(path==='/orientation') return typeof fx.answer==='number'?new Response('no',{status:fx.answer}):Response.json({model:'scrfd-orientation-v1',...fx.answer});
    return Response.json({model:'buffalo_l/w600k_r50',width:10,height:10,faces:[{box:[0,0,9,9],score:0.9,size:9,embedding:face}]});
  }})};
  sqlite.exec("INSERT INTO posts(id,author,body,created) VALUES('p1',1,'x',1)");
  sqlite.exec("INSERT INTO uploads VALUES('u1',1,'social/u1','image/jpeg','h','','p1',1)");
  objects.set('social/u1',jpeg(1));
  fx.key=()=>sqlite.prepare("SELECT object_key FROM uploads WHERE id='u1'").get().object_key;
  fx.checks=()=>fx.seen.filter(s=>s.path==='/orientation').length;
  fx.portrait=()=>sqlite.prepare("SELECT value FROM profile_fields WHERE member=2 AND field='portraitObject'").get().value;
  return fx;
}
const sideways={status:'candidate',angle:90,faces:2};
const message=body=>({body,attempts:1,ack(){this.acked=true;},retry(){this.retried=true;}});

test('a sideways upload is turned before its faces are read, and the original is kept', async()=>{
  const w=world(sideways);
  assert.equal((await scanPhoto(w.env,'p1','post/u1')).faces,1);
  assert.equal(w.key(),'social/u1-rot90');
  assert.deepEqual(w.objects.get('social/u1-rot90'),jpeg(6));
  assert.deepEqual(w.objects.get('social/u1'),jpeg(1));
  assert.deepEqual(w.seen.map(s=>s.path),['/orientation','/faces']);
  assert.deepEqual(w.seen[1].bytes,jpeg(6));
});
test('upright and uncertain uploads are left alone', async()=>{
  for(const answer of [{status:'upright',angle:0},{status:'review',angle:null}]) {
    const w=world(answer);
    await scanPhoto(w.env,'p1','post/u1');
    assert.equal(w.key(),'social/u1'); assert.equal(w.objects.has('social/u1-rot90'),false);
  }
});
test('one sideways face is not enough: that is often someone lying down', async()=>{
  for(const faces of [1,undefined]) {   // undefined: a face service from before the count was added
    const w=world({status:'candidate',angle:90,faces});
    assert.equal((await scanPhoto(w.env,'p1','post/u1')).faces,1);
    assert.equal(w.key(),'social/u1');
  }
});
test('a busy detector sends the job back to the queue instead of skipping the check', async()=>{
  const w=world(429), job=message({type:'media',post:'p1',media:'post/u1'});
  await handleQueue({messages:[job]},w.env);
  assert.equal(job.retried,true); assert.equal(w.sqlite.prepare('SELECT count(*) n FROM face_scans').get().n,0);
  w.answer=sideways;
  await handleQueue({messages:[message(job.body)]},w.env);
  assert.equal(w.key(),'social/u1-rot90');
});
test('a detector that cannot answer does not stop face tagging', async()=>{
  for(const status of [404,500]) {
    const w=world(status);
    assert.equal((await scanPhoto(w.env,'p1','post/u1')).faces,1);
    assert.equal(w.key(),'social/u1');
  }
});
test('a photo put back by hand is not turned again', async()=>{
  const w=world(sideways);
  await scanPhoto(w.env,'p1','post/u1');
  w.sqlite.exec("UPDATE uploads SET object_key='social/u1'; DELETE FROM face_scans");
  await scanPhoto(w.env,'p1','post/u1');
  assert.equal(w.key(),'social/u1');
});
test('a photo that is already turned is not checked again', async()=>{
  const w=world(sideways);
  await scanPhoto(w.env,'p1','post/u1'); await scanPhoto(w.env,'p1','post/u1');
  assert.equal(w.key(),'social/u1-rot90'); assert.equal(w.checks(),1);
});
test('no turned copy is left behind when the photo changed meanwhile', async()=>{
  const w=world(sideways), put=w.env.MEDIA.put;
  w.env.MEDIA.put=async(...x)=>{w.sqlite.exec("UPDATE uploads SET object_key='social/other'"); return put(...x);};
  await scanPhoto(w.env,'p1','post/u1');
  assert.equal(w.key(),'social/other'); assert.equal(w.objects.has('social/u1-rot90'),false);
});
test('photos scanned before are not queued for a check', async()=>{
  const w=world(sideways), queued=[];
  w.env.FACE_JOBS={send:async()=>{},sendBatch:async jobs=>queued.push(...jobs.map(j=>j.body))};
  await scanPhoto(w.env,'p1','post/u1');
  await sweep(w.env);
  assert.deepEqual(queued.filter(j=>j.type==='media'),[]);
});

test('a sideways profile photo is turned once, and replacing it removes both copies', async()=>{
  const w=world(sideways), cookie=await w.session(2,'a2');
  w.objects.set('profile/a',jpeg(1));
  w.sqlite.exec("INSERT INTO profile_fields VALUES(2,'portraitObject','profile/a')");
  assert.equal(await refreshRefs(w.env,2),1);
  assert.equal(w.portrait(),'profile/a-rot90');
  assert.deepEqual(w.objects.get('profile/a-rot90'),jpeg(6));
  assert.equal(w.sqlite.prepare("SELECT object_key FROM face_refs WHERE member=2 AND source='portrait'").get().object_key,'profile/a-rot90');
  const form=new FormData(); form.set('field','portraitObject'); form.set('photo',new File([jpeg(1)],'new.jpg',{type:'image/jpeg'}));
  const saved=await w.call('/profile',cookie,form);
  assert.equal(saved.headers.get('Location'),'/people/2');
  assert.equal(w.objects.has('profile/a'),false); assert.equal(w.objects.has('profile/a-rot90'),false);
});
test('a profile photo already in use as a reference is not checked at every rebuild', async()=>{
  const w=world({status:'upright',angle:0});
  w.objects.set('profile/a',jpeg(1));
  w.sqlite.exec("INSERT INTO profile_fields VALUES(2,'portraitObject','profile/a')");
  await refreshRefs(w.env,2); await refreshRefs(w.env,2);
  assert.equal(w.checks(),1);
});
