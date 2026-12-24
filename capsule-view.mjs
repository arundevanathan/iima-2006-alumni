import {fontFaces} from './theme.mjs';

export const prompts=[
  'What have the last 20 years taught me?',
  'What advice would I give my future self?',
  'What do I hope my life looks like in 2031?',
  'What is the one thing I want to accomplish by 2031?',
  'A message from the next generation'
];

const symbols=[
 'M9 18h6m-5 3h4M9 16c0-3-3-3-3-7a6 6 0 0 1 12 0c0 4-3 4-3 7zM2 9h2m16 0h2M4 2l1.5 1.5M20 2l-1.5 1.5',
 'M4 20l5-11 11-5-5 11zM9 9l6 6M4 20l-2 2M20 4l2-2',
 'M12 22v-9Q1 14 2 5q10 0 10 8M12 11q9 0 10-9-10 0-10 9',
 'M2 20l7-8 3 3 4-6 6 11M16 9V2h6l-2 2 2 2h-6',
 'M8 8a4 4 0 1 0 8 0 4 4 0 1 0-8 0M5 21a7 7 0 0 1 14 0M5 6a3 3 0 0 0 0 6q-4 1-4 7M19 6a3 3 0 0 1 0 6q4 1 4 7',
 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 15v2',
 'M2 5h20v14H2zM2 5l10 8L22 5'
];
const icon=i=>`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.45"><path d="${symbols[i]}"/></svg>`;
export const waves=`<svg class="waves" aria-hidden="true" viewBox="0 0 760 84" preserveAspectRatio="none"><defs><linearGradient id="r"><stop stop-color="#ac4422"/><stop offset=".29" stop-color="#bd592b"/><stop offset=".49" stop-color="#76703c"/><stop offset=".72" stop-color="#797139"/><stop offset="1" stop-color="#d68e26"/></linearGradient></defs><path fill="url(#r)" d="M0 40Q85-18 210 20T470 42C590 23 654-19 760 9V84H0Z"/><path fill="#f7dfbe" d="M0 84Q152 19 294 44T530 54Q690-5 760 26V84Z"/><path fill="#10394e" d="M168 84Q263 41 369 63T600 55Q695 26 760 37V84Z"/></svg>`;

const css=`${fontFaces}
*{box-sizing:border-box}
:root{--rust:#9e4322;--navy:#10394e;--olive:#676431;--paper:#fff9f1;--serif:"Source Serif 4",Georgia,serif;color:#29241f;background:#ede5d9;font:17px/1.42 "Source Sans 3",sans-serif}
body{margin:0;padding:0 16px 28px} a{color:var(--navy);text-underline-offset:4px}
nav,main{max-width:940px;margin:auto}
nav{display:flex;align-items:center;justify-content:space-between;gap:1rem;padding:16px 2px;font-size:15px}
nav a{text-decoration:none;font-weight:600}
nav span{text-align:right;overflow-wrap:anywhere}
main{background:var(--paper);border:1px solid #915434;box-shadow:0 0 0 7px var(--paper),0 9px 20px #65371626}
article{padding:clamp(22px,5vw,55px) clamp(20px,6vw,68px) 0}
header{display:flex;align-items:center;justify-content:space-between;gap:24px;border-bottom:1px solid #d8bda8;padding-bottom:26px}
header img{width:clamp(134px,20vw,184px);filter:brightness(1.02)}
h1,h2,h3,p{margin:0}
h1{font:italic 500 clamp(48px,7vw,78px)/1.08 var(--serif);letter-spacing:-.055em;color:var(--rust)}
.subtitle{font:italic clamp(19px,3vw,26px)/1.4 var(--serif);margin-top:5px}
.intro{margin:24px 0 30px;max-width:65ch;font-size:18px}
h2,.stamp{font-size:14px;letter-spacing:.15em;text-transform:uppercase;font-weight:600}
h2{display:inline-block;background:var(--olive);padding:6px 16px;color:white}
h2.blue,button,.button{background:var(--navy)}
.stamp{display:inline-block;color:var(--olive);padding-left:12px;font-size:12px}
.blue+.stamp{color:var(--navy)}
section+section{margin-top:34px}
.question{display:grid;grid-template-columns:32% 1fr;align-items:start;gap:22px;margin:23px 0}
label,.prompt,h3{font:500 22px/1.19 var(--serif);letter-spacing:-.02em}
label svg,.prompt svg,.badge svg{box-sizing:content-box;display:block;width:24px;height:24px;padding:8px;border-radius:50%;background:var(--olive);color:white;margin-bottom:9px}
.q0 svg{background:#b57412}.q3 svg,.badge svg{background:var(--navy)}
textarea{border:none;border-radius:0;border-left:1px solid #b17b56;resize:vertical;display:block;width:100%;padding:0 12px;min-height:128px;line-height:32px;font:18px/32px var(--serif);color:#1b3545;background:repeating-linear-gradient(transparent 0 31px,#b9ac9d 31px 32px) content-box;background-attachment:local}
:focus-visible{outline:3px solid #277797;outline-offset:4px}
.family{border-radius:12px;background:#faebda;padding:23px;margin-bottom:25px}
.family .question{margin:0}.family label,.family .prompt{color:#8d371b}
.hint{display:block;font:italic 16px/1.4 var(--serif);margin-top:9px;color:#524337}
.upload{margin-top:20px;border-top:1px solid #d9c1a8;padding-top:18px}
input{max-width:100%;font:inherit}input::file-selector-button,.secondary{color:var(--navy);font:600 16px "Source Sans 3",sans-serif;background:transparent;cursor:pointer;border:1px solid;border-radius:6px;padding:10px 15px;margin-right:10px}
#preview img,#preview video{display:block;max-width:100%;max-height:260px;margin:12px auto}
button,.button{font:600 18px "Source Sans 3",sans-serif;text-decoration:none;color:white;border:none;display:inline-flex;align-items:center;justify-content:center;gap:10px;border-radius:6px;padding:13px 23px;cursor:pointer}
button svg,.button svg{width:21px;height:21px}
button:hover,.button:hover{filter:brightness(1.24)}
button:disabled{opacity:.55;cursor:wait}
[hidden]{display:none!important}
.actions{text-align:center;margin-top:26px}
.actions p,.message p{max-width:53ch;margin:10px auto 18px}
#status{color:#963d1f;font-weight:600;overflow-wrap:anywhere}
.message{padding:42px 0 16px;text-align:center}
.message h3{font:italic 34px/1.2 var(--serif);color:var(--rust)}
.badge svg{margin:0 auto 16px;padding:15px;width:33px;height:33px}
.waves{width:100%;height:clamp(53px,11vw,100px);display:block;margin-top:30px}
.invite .question{display:block;margin:14px 0}.invite .prompt{display:flex;align-items:center;gap:14px;font-size:20px}.invite .prompt svg{margin:0;flex:none}
dialog{width:min(92vw,520px);max-height:85dvh;overflow:auto;background:var(--paper);border:1px solid #915434;padding:25px;color:inherit}
dialog::backdrop{background:#102634ab}dialog p{margin:12px 0}dialog strong{color:var(--rust)}dialog div p{white-space:pre-wrap;overflow-wrap:anywhere;font-family:var(--serif)}dialog button{margin-top:9px}
@media(max-width:640px){
body{padding:0 12px 16px}nav{font-size:14px;padding:14px 2px}
main{box-shadow:0 0 0 4px var(--paper)}
header{align-items:flex-start;flex-direction:column-reverse;gap:14px;padding-bottom:16px}header img{width:114px}
h1{font-size:clamp(42px,12vw,60px)}.intro{font-size:17px;margin:18px 0 23px}
.question{display:block;margin:21px 0 25px}label,.prompt{font-size:21px;display:block}label svg,.prompt svg{float:left;margin:1px 12px 4px 0;width:21px;height:21px}
textarea{border:0;padding:0;clear:both;margin-top:12px;font-size:17px}
h2{font-size:12px;padding:6px 10px}.stamp{font-size:10px;padding:0 0 0 8px;letter-spacing:.09em}
.family{padding:17px;margin-inline:-8px}.family .hint{clear:both}.actions button,.button,dialog button{width:100%}
}
`;

function letter(write) {
  const question=i=>`<div class="question q`+i+`">`+
    (write?`<label for="a`+i+`">`+icon(i)+prompts[i]+(i===4?'<span class="hint">A wish, a drawing or a few words from your children.</span>':'')+
      `</label><textarea id="a`+i+`" rows="4" maxlength="4000" autocomplete="off" spellcheck="false" dir="auto"></textarea>`:
      '<p class="prompt">'+icon(i)+prompts[i]+'</p>')+'</div>';
  return '<section><h2>Reflections</h2><span class="stamp">The last 20 years</span>'+question(0)+question(1)+'</section>'+
    '<section><h2 class="blue">Looking ahead</h2><span class="stamp">Hopes &amp; goals</span>'+question(2)+question(3)+'</section>'+
    '<section class="family">'+question(4)+(write?`<div class="upload">
    <input id="media" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,image/gif,video/mp4,video/quicktime,video/webm,video/x-m4v,.heic,.heif,.mov" aria-label="Attach a photo or video" aria-describedby="limits">
    <span id="limits" class="hint">Optional · One photo or video, up to 40 MB. You can also send just the attachment.</span>
    <div id="preview"></div><button id="remove" class="secondary" hidden>Remove attachment</button>
    <p id="fileError" role="alert"></p></div>`:'')+'</section>';
}

export function capsulePage(state,member,escape) {
  const start='<a class="button" href="/signin?next=%2Ftime-capsule">Sign in to write your note</a>';
  const message=(title,description,action='')=>'<div class="message"><div class="badge">'+icon(5)+'</div><h3>'+title+'</h3><p>'+description+'</p>'+action+'</div>';
  const home='<a href="/">Back to the reunion site</a>';
  const receipt=message('Sealed for 2031','Your note is encrypted and saved in two places. We’ll bring it back at our 25-year reunion. Until then, you can’t read or change it here.',home);
  const intro='<p class="intro">Five years from now, we’ll gather for our 25-year reunion. What would you like to remember about your life today?</p>';
  let content;
  if(state==='sealed')content=receipt;
  else if(state==='unavailable')content=message('We can’t reach the archive','Please check again in a few minutes.','<a href="/time-capsule">Try again</a>');
  else if(state==='closed')content=message('It’s 2031','The collection is closed. The reunion organisers will coordinate the return of the letters.',home);
  else if(state==='invite')content=intro+start+'<p style="margin:12px 0 30px">Open to the whole batch, in Jaipur or at home. Pick any prompt. You can also add a photo or video.</p>'+letter(false)+'<div class="actions">'+start+'</div>';
  else content=intro+`<p style="margin-bottom:26px">Answer any prompt. Write up to 4,000 characters each. Your draft stays in this tab. Closing or refreshing will clear it.</p>`+letter(true)+
    `<div class="actions"><p>Your device encrypts your note and attachment before upload. The reunion custodians will use a separate key to return your letter in 2031. It won’t appear in the gallery or on your profile.</p>
    <button id="review" disabled>`+icon(6)+`Review my note</button><p id="status" role="status" aria-live="polite"></p>
    <a id="signin" href="/signin?next=%2Ftime-capsule" target="_blank" rel="noopener" hidden>Sign in again in a new tab</a>
    <noscript>Enable JavaScript to encrypt and seal your note.</noscript></div>
    <dialog aria-labelledby="confirm"><h3 id="confirm">Your letter to 2031</h3><div id="summary"></div>
    <p>One letter per person. Once sealed, it can’t be reopened or edited on the site.</p>
    <button class="secondary" id="edit" autofocus>Keep writing</button><button id="seal">`+icon(5)+`Seal until 2031</button></dialog>
    <template id="receipt">`+receipt+`</template><script src="/time-capsule/client.js" defer></script>`;
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
    <title>Dear 2031… · IIMA ’06 Time Capsule</title><meta property="og:title" content="Dear 2031… · IIMA ’06 Time Capsule">
    <meta property="og:description" content="Write a note to your future self. We’ll bring it back at our 25-year reunion.">
    <meta property="og:image" content="https://iima-class-of-2006.in/assets/machate-raho.webp">
    <meta property="og:url" content="https://iima-class-of-2006.in/time-capsule">
    <style>`+css+`</style></head><body><nav><a href="/">← Reunion site</a><span id="author" data-id="`+(member?.id||'')+`">`+
    (member?escape(member.name):'IIMA · Class of 2006')+`</span></nav><main class="`+state+`"><article>
    <header><div><h1>Dear 2031…</h1><p class="subtitle">A note to my future self</p></div>
    <img alt="Machate Raho · Class of ’06 · 20 years later" src="/assets/machate-raho.webp"></header>
    <div id="letter">`+content+'</div></article>'+waves+'</main></body></html>',{headers:{
    'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','Referrer-Policy':'same-origin',
    'Content-Security-Policy':"default-src 'none'; script-src 'self'; connect-src 'self'; img-src 'self' blob:; media-src blob:; style-src 'unsafe-inline'; font-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"
  }});
}

// Standalone functions sent as an external script under the site's CSP.
export async function encryptLetter(publicKey,metadata,file) {
  const enc=new TextEncoder(), subtle=crypto.subtle;
  const rsa=await subtle.importKey('spki',Uint8Array.from(atob(publicKey),c=>c.charCodeAt(0)),
    {name:'RSA-OAEP',hash:'SHA-256'},false,['wrapKey']);
  const aes=await subtle.generateKey({name:'AES-GCM',length:256},true,['encrypt']);
  const header=new Uint8Array(408);
  header.set(enc.encode('IIMA06v1'));
  new DataView(header.buffer).setUint32(8,metadata.member);
  const iv=crypto.getRandomValues(header.subarray(12,24));
  header.set(new Uint8Array(await subtle.wrapKey('raw',aes,rsa,'RSA-OAEP')),24);
  const plain=await new Blob([JSON.stringify(metadata),'\n',...(file?[file]:[])]).arrayBuffer();
  const ciphertext=await subtle.encrypt({name:'AES-GCM',iv,additionalData:header},aes,plain);
  const body=new Blob([header,ciphertext],{type:'application/octet-stream'});
  const digest=Array.from(new Uint8Array(await subtle.digest('SHA-256',await body.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('');
  return {body,digest};
}

const compose=String.raw`function compose(key,limit,encrypt,prompts) {
  const el=id=>document.getElementById(id);
  const inputs=Array.from(document.querySelectorAll('textarea')),media=el('media'),dialog=document.querySelector('dialog');
  const review=el('review'),status=el('status'),author=el('author');
  let previewURL,busy=false,packet=null;
  const reset=()=>{ packet=null; status.textContent=''; };
  function invalidate(){
    reset();
    if(previewURL)URL.revokeObjectURL(previewURL);
    previewURL=null;
    el('preview').replaceChildren();
    el('remove').hidden=true;
    el('fileError').textContent='';
    const file=media.files[0];
    if(!file)return;
    el('remove').hidden=false;
    const type=mediaType(file);
    if(!file.size||file.size>limit||!type){
      el('fileError').textContent='Choose a non-empty photo or video up to 40 MB, or remove this file to continue.';
      return;
    }
    const preview=document.createElement(type.startsWith('video/')?'video':'img');
    preview.controls=true;
    preview.alt='Your attachment';
    preview.src=previewURL=URL.createObjectURL(file);
    preview.onerror=()=>{el('preview').textContent='Preview unavailable on this device. The original file will still be included.';};
    el('preview').append(preview);
  }
  function mediaType(file){
    const ext=file.name.split('.').pop().toLowerCase();
    const types={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',gif:'image/gif',webp:'image/webp',heic:'image/heic',heif:'image/heif',mp4:'video/mp4',mov:'video/quicktime',webm:'video/webm',m4v:'video/x-m4v'};
    return Object.values(types).includes(file.type)?file.type:(!file.type&&Object.hasOwn(types,ext)?types[ext]:null);
  }
  function note(){
    const file=media.files[0];
    return {member:Number(author.dataset.id),name:author.textContent,created:new Date().toISOString(),
      answers:inputs.map((input,index)=>({prompt:prompts[index],text:input.value.trim()})),
      attachment:file?{type:mediaType(file),size:file.size}:null};
  }
  inputs.forEach(input=>input.oninput=reset);
  media.onchange=invalidate;
  el('remove').onclick=()=>{media.value='';invalidate();};
  const leave=event=>{
    if(busy||media.files.length||inputs.some(i=>i.value.trim())){event.preventDefault();event.returnValue=true;}
  };
  window.addEventListener('beforeunload',leave);
  window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
  if(!window.crypto?.subtle||!dialog.showModal){status.textContent='Open this page in an up-to-date browser to seal your letter.';return;}
  review.disabled=false;
  review.onclick=()=>{
    const data=note();
    if(el('fileError').textContent){media.focus();return;}
    if(!data.attachment&&!data.answers.some(a=>a.text)){
      status.textContent='Write a response or add a photo or video first.';return;
    }
    const summary=el('summary');
    summary.replaceChildren();
    const add=(tag,text)=>{const node=document.createElement(tag);node.textContent=text;summary.append(node);};
    for(const a of data.answers)if(a.text){add('strong',a.prompt);add('p',a.text);}
    if(data.attachment)add('p','Attachment · '+media.files[0].name+' ('+Math.ceil(data.attachment.size/1024)+' KB)');
    status.textContent='';
    dialog.showModal();
    dialog.scrollTop=0;
  };
  el('edit').onclick=()=>dialog.close();
  el('seal').onclick=async()=>{
    if(busy||!dialog.open)return;
    dialog.close();
    busy=true;
    const controls=[...inputs,review,media,el('remove')];
    controls.forEach(c=>c.disabled=true);
    el('signin').hidden=true;
    try{
      status.textContent='Encrypting your letter…';
      packet ||= await encrypt(key,note(),media.files[0]);
      status.textContent='Saving both copies. Please keep this page open…';
      const res=await fetch('/time-capsule',{method:'POST',redirect:'error',body:packet.body,
        headers:{'X-Capsule-SHA256':packet.digest,'X-Capsule-Size':String(packet.body.size)}});
      const {state}=await res.json();
      if(state==='signin'){
        el('signin').hidden=false;
        status.textContent='Sign in again, then return to this tab and retry.';
        return;
      }
      if(state==='invalid'){status.textContent='We couldn’t verify this letter. Please check the attachment and try again.';return;}
      if(state==='already'){status.textContent='Another letter is already sealed for this account. This draft did not replace it.';return;}
      if(!res.ok||state!=='sealed')throw new Error();
      window.removeEventListener('beforeunload',leave);
      inputs.forEach(i=>i.value='');
      media.value='';
      invalidate();
      el('letter').replaceChildren(el('receipt').content.cloneNode(true));
      window.scrollTo(0,0);
      const heading=document.querySelector('h3');heading.tabIndex=-1;heading.focus();
    }catch{
      status.textContent='We couldn’t confirm both copies. Your draft is still here. Try sealing it again. A saved letter will never be overwritten.';
    }finally{
      controls.forEach(c=>c.disabled=false);
      busy=false;
    }
  };
}`;
export const capsuleClient=(key,limit)=>'('+compose+')('+JSON.stringify(key)+','+limit+',('+encryptLetter.toString()+'),'+JSON.stringify(prompts)+');';

