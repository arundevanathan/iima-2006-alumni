import {capsuleKey} from './capsule-key.mjs';
import {capsulePage,capsuleClient} from './capsule-view.mjs';

export const maxFile = 40 * 1024 * 1024;
const maxEnvelope = maxFile + 128 * 1024;
const prefix = new TextEncoder().encode('IIMA06v1');
const sealedPath = id => 'v1/'+id+'.capsule';
const closeAt = Date.parse('2031-01-01T00:00:00+05:30');
const reply = (status, state) => Response.json({state},{status,headers:{'Cache-Control':'private, no-store'}});
const createOnly = () => ({onlyIf:new Headers({'If-None-Match':'*'}), httpMetadata:{contentType:'application/octet-stream'}});

// Some proxies forward a chunked body. Bound it as it arrives, even if
// Content-Length was omitted or differs from the size reported by the browser.
async function readEnvelope(body,size){
  if(!body)return null;
  const bytes=new Uint8Array(size);
  let offset=0;
  const reader=body.getReader();
  for(;;){
    const {value,done}=await reader.read();
    if(done)return offset===size?bytes:null;
    if(offset+value.byteLength>size){
      await reader.cancel();
      return null;
    }
    bytes.set(value,offset);
    offset+=value.byteLength;
  }
}

// Only the first conditional write wins, even across two devices. If the second
// write is interrupted, the next visit repairs it from the committed ciphertext.
async function ensureCopy(primary,mirror,key,original) {
  let copy = await mirror.head(key);
  if(!copy){
    const stored=await primary.get(key);
    if(!stored) throw new Error('Missing original');
    copy = await mirror.put(key,stored.body,{...createOnly(),sha256:original.customMetadata.digest,
      customMetadata:original.customMetadata}) || await mirror.head(key);
  }
  if(!copy || copy.size!==original.size || copy.customMetadata.digest!==original.customMetadata.digest)
    throw new Error('Archive mismatch');
}

export async function capsuleRoute(req,env,member,escape) {
  const post=req.method==='POST', path=new URL(req.url).pathname;
  if(path==='/time-capsule/client.js'&&!post)
    return new Response(capsuleClient(capsuleKey,maxFile),{headers:{'Content-Type':'application/javascript; charset=utf-8'}});
  if(path!=='/time-capsule')return new Response('Page unavailable',{status:404});
  const page=state=>capsulePage(state,member,escape);
  if(post&&!member)return reply(401,'signin');
  const primary=env.CAPSULES, mirror=env.CAPSULE_BACKUP;
  if(!primary||!mirror||env.PREVIEW_LABEL)return post?reply(503,'unavailable'):page('unavailable');
  if(Date.now()>=closeAt)return post?reply(410,'closed'):page('closed');
  if(!member)return page('invite');
  const key=sealedPath(member.id);
  try {
    let current=await primary.head(key);
    if(!current && post){
      const size=Number(req.headers.get('Content-Length')??req.headers.get('X-Capsule-Size'));
      const digest=req.headers.get('X-Capsule-SHA256');
      if(req.headers.get('Content-Type')!=='application/octet-stream'||!Number.isSafeInteger(size)||
          size<=424||size>maxEnvelope||!/^[a-f0-9]{64}$/.test(digest))return reply(400,'invalid');
      const bytes=await readEnvelope(req.body,size);
      if(!bytes||!prefix.every((v,i)=>bytes[i]===v)||new DataView(bytes.buffer).getUint32(8)!==member.id)
        return reply(400,'invalid');
      current=await primary.put(key,bytes,{...createOnly(),sha256:digest,customMetadata:{digest}}) || await primary.head(key);
      if(!current)return reply(503,'retry');
    }
    if(!current)return page('write');
    await ensureCopy(primary,mirror,key,current);
    if(post && req.headers.get('X-Capsule-SHA256')!==current.customMetadata.digest)return reply(409,'already');
    return post?reply(200,'sealed'):page('sealed');
  } catch {
    return post?reply(503,'retry'):page('unavailable');
  }
}
