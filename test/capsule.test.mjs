import test from 'node:test';
import assert from 'node:assert/strict';
import {crc32} from 'node:zlib';
import {capsuleRoute,maxFile} from '../capsule.mjs';
import {prompts} from '../capsule-view.mjs';
import worker from '../worker.mjs';

const base='https://test.example/time-capsule';
const member={id:7,name:'Test Member'};
const get=()=>new Request(base);
const route=(req,env,who=member)=>capsuleRoute(req,env,who,String);
const post=({body,id})=>new Request(base,{method:'POST',body,headers:{'X-Capsule-Submission':id,'Content-Length':body.size}});
const makePacket=(answers=['A private thought 🌱','','','',''],type='image/png',file='test')=>({
  id:crypto.randomUUID(),body:new Blob([JSON.stringify({member:7,answers,type}),'\n',file],{type:'application/octet-stream'})
});
function bucket(){
  const objects=new Map();
  return {objects,head:async k=>objects.get(k),get:async k=>objects.get(k),
    async put(k,bytes,opts){
      assert.equal(opts.onlyIf.get('If-None-Match'),'*');
      if(objects.has(k))return null;
      const body=Buffer.from(bytes instanceof Blob?await bytes.arrayBuffer():bytes);
      assert.equal(opts.httpMetadata.contentType,'application/zip');
      const rec={body,size:body.length,etag:String(crc32(body)),customMetadata:opts.customMetadata};
      objects.set(k,rec);
      return rec;
    }};
}
const stores=()=>({CAPSULES:bucket(),CAPSULE_BACKUP:bucket()});

test('public invitation, standard sign-in, same-origin write and no anonymous upload',async()=>{
  const env=stores();
  const invite=await (await worker.fetch(get(),env)).text();
  assert.match(invite,/signin\?next=%2Ftime-capsule/);
  assert.doesNotMatch(invite,/<textarea/);
  for(const prompt of prompts)assert.ok(invite.includes(prompt));
  const req=post(makePacket());
  assert.equal((await worker.fetch(req,env)).status,403);
  req.headers.set('Origin','https://test.example');
  assert.equal((await worker.fetch(req,env)).status,401);
  assert.equal(env.CAPSULES.objects.size,0);
});
test('ordinary ZIP contains UTF-8 letter and unchanged optional media, with no password',async()=>{
  for(const type of ['','image/png','video/mp4']){
    const env=stores();
    const request=post(makePacket(undefined,type,type?'test':''));
    assert.equal((await route(request,env)).status,200);
    const {body}=env.CAPSULES.objects.get('letters/7.zip');
    let offset=0;
    function read(name){
      assert.equal(body.readUInt32LE(offset),0x04034b50);
      assert.equal(body.readUInt16LE(offset+6),0);
      const length=body.readUInt32LE(offset+18),start=offset+30+body.readUInt16LE(offset+26);
      assert.equal(body.toString('utf8',offset+30,start),name);
      const part=body.subarray(start,start+length);
      assert.equal(crc32(part),body.readUInt32LE(offset+14));
      offset=start+length;
      return part.toString();
    }
    const note=read('Dear-2031.txt');
    assert.ok(note.includes('Test Member')&&note.includes(prompts[0])&&note.includes('A private thought 🌱'));
    if(type)assert.equal(read('attachment.'+type.split('/')[1]),'test');
    assert.equal(body.readUInt32LE(offset),0x02014b50);
  }
});
test('reject empty, malformed, too long or unsupported responses, accept media alone',async()=>{
  const env=stores(),empty=Array(5).fill('');
  for(const packet of [makePacket(empty,'',''),makePacket([]),makePacket(Array(5).fill('a'.repeat(4001))),makePacket(empty,'text/html')])
    assert.equal((await route(post(packet),env)).status,400);
  assert.equal((await route(post(makePacket(empty)),env)).status,200);
});
test('member only, first seal wins, retry is idempotent, receipts never include text or a download',async()=>{
  const env=stores(),first=makePacket(),second=makePacket();
  assert.equal((await route(post(first),env,{id:9})).status,400);
  const oversized=post(first);
  oversized.headers.set('Content-Length',maxFile+200000);
  assert.equal((await route(oversized,env)).status,400);
  assert.equal(env.CAPSULES.objects.size,0);
  const results=await Promise.all([route(post(first),env),route(post(second),env)]);
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
  assert.equal((await route(post(results[0].ok?first:second),env)).status,200);
  assert.deepEqual(env.CAPSULES.objects,env.CAPSULE_BACKUP.objects);
  const receipt=await (await route(get(),env)).text();
  assert.match(receipt,/Sealed for 2031/);
  assert.doesNotMatch(receipt,/private thought|<textarea|\.capsule/);
  assert.match(await (await route(get(),env,{id:9,role:'admin'})).text(),/<textarea/);
  assert.equal((await route(new Request(base+'/7'),env)).status,404);
});
test('lost connection between writes is repaired from the original',async()=>{
  const env=stores(),packet=makePacket(),put=env.CAPSULE_BACKUP.put;
  env.CAPSULE_BACKUP.put=()=>{throw Error('offline');};
  assert.equal((await route(post(packet),env)).status,503);
  assert.equal(env.CAPSULES.objects.size,1);
  env.CAPSULE_BACKUP.put=put;
  assert.match(await (await route(get(),env)).text(),/Sealed for 2031/);
  assert.deepEqual(env.CAPSULES.objects,env.CAPSULE_BACKUP.objects);
});
test('chunked uploads enforce the client size limit and require exact byte count',async()=>{
  const env=stores(),packet=makePacket();
  function chunked(n){
    const req=post(packet);
    req.headers.delete('Content-Length');
    req.headers.set('X-Capsule-Size',n);
    return req;
  }
  for(const delta of [-1,1])assert.equal((await route(chunked(packet.body.size+delta),env)).status,400);
  assert.equal(env.CAPSULES.objects.size,0);
  assert.equal((await route(chunked(packet.body.size),env)).status,200);
});
