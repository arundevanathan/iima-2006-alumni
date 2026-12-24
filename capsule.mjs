import {capsulePage,capsuleClient,prompts,mediaTypes} from './capsule-view.mjs';
import {zip} from './reunion-export.mjs';

export const maxFile = 40 * 1024 * 1024;
const maxInfo = 128 * 1024;
const sealedPath = id => 'letters/'+id+'.zip';
const closeAt = Date.parse('2031-01-01T00:00:00+05:30');
const reply = (status, state) => Response.json({state},{status,headers:{'Cache-Control':'private, no-store'}});
const createOnly = () => ({onlyIf:new Headers({'If-None-Match':'*'}), httpMetadata:{contentType:'application/zip'}});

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
// write is interrupted, the next visit repairs it from the saved ZIP.
async function ensureCopy(primary,mirror,key,original) {
  let copy = await mirror.head(key);
  if(!copy){
    const stored=await primary.get(key);
    if(!stored) throw new Error('Missing original');
    copy = await mirror.put(key,stored.body,{...createOnly(),
      customMetadata:original.customMetadata}) || await mirror.head(key);
  }
  if(!copy || copy.size!==original.size || copy.etag!==original.etag || copy.customMetadata.submission!==original.customMetadata.submission)
    throw new Error('Archive mismatch');
}

// A single ZIP keeps the note and its optional file together in both buckets.
// Derive the author and prompt text on the server. Never use a supplied filename.
function makeLetter(bytes,member){
  if(!bytes)return null;
  const end=bytes.indexOf(10);
  if(end<1||end>maxInfo)return null;
  let data;
  try{data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,end)));}
  catch{return null;}
  if(data?.member!==member.id||!Array.isArray(data.answers)||data.answers.length!==prompts.length||
      data.answers.some(a=>typeof a!=='string'||a.length>4000))return null;
  const file=bytes.subarray(end+1);
  const ext=Object.keys(mediaTypes).find(k=>mediaTypes[k]===data.type);
  if(file.length>maxFile || (file.length?!ext:data.type!==''))return null;
  const answers=data.answers.map((text,i)=>text.trim()?prompts[i]+'\n'+text.trim():'').filter(Boolean);
  if(!file.length&&!answers.length)return null;
  const files={'Dear-2031.txt':['Dear 2031…',member.name+' · IIMA ’06 · '+member.id,
    new Date().toISOString(),...answers].join('\n\n')+'\n'};
  if(file.length)files['attachment.'+ext]=file;
  return zip(files);
}

export async function capsuleRoute(req,env,member,escape) {
  const post=req.method==='POST', path=new URL(req.url).pathname;
  if(path==='/time-capsule/client.js'&&!post)
    return new Response("document.getElementById('status').textContent='Please refresh this page before writing your note.';",{headers:{'Content-Type':'application/javascript; charset=utf-8'}});
  if(path==='/time-capsule/client-v2.js'&&!post)
    return new Response(capsuleClient(maxFile),{headers:{'Content-Type':'application/javascript; charset=utf-8'}});
  if(path!=='/time-capsule')return new Response('Page unavailable',{status:404});
  const page=state=>capsulePage(state,member,escape);
  if(post&&!member)return reply(401,'signin');
  const primary=env.CAPSULES, mirror=env.CAPSULE_BACKUP;
  if(!primary||!mirror||env.PREVIEW_LABEL)return post?reply(503,'unavailable'):page('unavailable');
  if(Date.now()>=closeAt)return post?reply(410,'closed'):page('closed');
  if(!member)return page('invite');
  const key=sealedPath(member.id);
  try {
    const submission=req.headers.get('X-Capsule-Submission');
    let current=await primary.head(key);
    if(!current){
      // During the changeover, respect anything already submitted on the first release.
      const prior='v1/'+member.id+'.capsule';
      if(await primary.head(prior))return post?reply(409,'already'):page('sealed');
    }
    if(!current && post){
      const size=Number(req.headers.get('Content-Length')??req.headers.get('X-Capsule-Size'));
      if(req.headers.get('Content-Type')!=='application/octet-stream'||!Number.isSafeInteger(size)||
          size<1||size>maxFile+maxInfo+1||!/^[-a-f0-9]{36}$/.test(submission))return reply(400,'invalid');
      const archive=makeLetter(await readEnvelope(req.body,size),member);
      if(!archive)return reply(400,'invalid');
      current=await primary.put(key,archive,{...createOnly(),customMetadata:{submission}}) || await primary.head(key);
      if(!current)return reply(503,'retry');
    }
    if(!current)return page('write');
    await ensureCopy(primary,mirror,key,current);
    if(post && submission!==current.customMetadata.submission)return reply(409,'already');
    return post?reply(200,'sealed'):page('sealed');
  } catch {
    return post?reply(503,'retry'):page('unavailable');
  }
}
