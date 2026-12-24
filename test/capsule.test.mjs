import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,createHash} from 'node:crypto';
import {capsuleRoute,maxFile} from '../capsule.mjs';
import {encryptLetter,prompts} from '../capsule-view.mjs';
import {readLetter} from '../tools/open-capsule.mjs';
import worker from '../worker.mjs';

const {publicKey,privateKey}=generateKeyPairSync('rsa',{modulusLength:3072});
const key=publicKey.export({format:'der',type:'spki'}).toString('base64');
const base='https://test.example/time-capsule';
const member={id:7,name:'Test Member'};
const get=()=>new Request(base);
const route=(req,env,who=member)=>capsuleRoute(req,env,who,String);
const post=({body,digest})=>new Request(base,{method:'POST',body,headers:{'X-Capsule-SHA256':digest,'Content-Length':body.size}});
const metadata={member:7,answers:[{prompt:prompts[0],text:'A private thought 🌱'}],attachment:{size:4,type:'image/png'}};
const encrypt=()=>encryptLetter(key,metadata,new Blob(['test']));
function bucket(){
  const objects=new Map();
  return {objects,head:async k=>objects.get(k),get:async k=>objects.get(k),
    async put(k,bytes,opts){
      assert.equal(opts.onlyIf.get('If-None-Match'),'*');
      if(objects.has(k))return null;
      const body=Buffer.from(bytes);
      if(createHash('sha256').update(body).digest('hex')!==opts.sha256)throw Error('Bad checksum');
      const rec={body,size:body.length,customMetadata:opts.customMetadata};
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
  const req=post(await encrypt());
  assert.equal((await worker.fetch(req,env)).status,403);
  req.headers.set('Origin','https://test.example');
  assert.equal((await worker.fetch(req,env)).status,401);
  assert.equal(env.CAPSULES.objects.size,0);
});
test('letter and media round trip offline only, protected against accidental alteration',async()=>{
  const {body}=await encrypt(),bytes=Buffer.from(await body.arrayBuffer());
  assert.equal(bytes.includes('private thought'),false);
  const {note,file}=await readLetter(bytes,privateKey);
  assert.deepEqual(note,metadata);assert.equal(file.toString(),'test');
  bytes[410]^=1;
  await assert.rejects(readLetter(bytes,privateKey));
});
test('member only, first seal wins, retry is idempotent, receipts never include text or a download',async()=>{
  const env=stores(),first=await encrypt(),second=await encrypt();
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
  const env=stores(),packet=await encrypt(),put=env.CAPSULE_BACKUP.put;
  env.CAPSULE_BACKUP.put=()=>{throw Error('offline');};
  assert.equal((await route(post(packet),env)).status,503);
  assert.equal(env.CAPSULES.objects.size,1);
  env.CAPSULE_BACKUP.put=put;
  assert.match(await (await route(get(),env)).text(),/Sealed for 2031/);
  assert.deepEqual(env.CAPSULES.objects,env.CAPSULE_BACKUP.objects);
});
test('chunked uploads enforce the client size limit and require exact byte count',async()=>{
  const env=stores(),packet=await encrypt();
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
