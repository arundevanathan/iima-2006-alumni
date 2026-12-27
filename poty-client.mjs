import {demoSource} from './poty-demo.mjs';
// Wrangler may emit __name calls inside the two serialised functions.
const client=preview=>String.raw`
(()=>{
  const root=document.querySelector('.py');
  ${preview?'const __name = fn => fn; const demo='+demoSource+';':'const demo=null;'}
  let deadline=0;
  function clock(ms){
    deadline=ms>0 ? Date.now()+ms : 0;
  }
  function tick(){
    if(!deadline)return;
    const seconds=Math.max(0,Math.ceil((deadline-Date.now())/1000));
    for(const counter of root.querySelectorAll('[data-countdown]')){
      if(counter.textContent!==String(seconds))counter.textContent=seconds;
      counter.closest('.ps-clock')?.classList.toggle('is-ending',seconds<=10);
    }
    if(seconds===0){
      deadline=0;
      if(demo){if(demo.expire())refresh();}
      else {
        const submit=root.querySelector('input[name=action][value=vote]')?.form.querySelector('button[type=submit]');
        if(submit)submit.disabled=true;
        if(!polling){clearTimeout(timer);loop();}
      }
    }
  }
  function refresh(){
    root.innerHTML=demo.html();
    bind();
    (root.querySelector('#poty,.py-stage')||root).scrollIntoView({block:'start'});
  }
  function bind(){
    clock(Number(root.querySelector('[data-countdown]')?.textContent)*1000);
    root.querySelector('[data-award]')?.addEventListener('change',event=>{
      if(!demo)return location.assign(event.target.value);
      demo.navigate(new URL(event.target.value,location.href));
      refresh();
    });
    const arch=root.querySelector('.py-arches [aria-current]');
    if(arch){
      const row=arch.parentElement;
      row.scrollLeft+=arch.getBoundingClientRect().left-row.getBoundingClientRect().left-(row.clientWidth-arch.clientWidth)/2;
    }
    for(const picker of root.querySelectorAll('.py-picker')){
      const search=picker.querySelector('input');
      const select=picker.querySelector('select');
      const [prompt,...people]=select.options;
      search.parentElement.hidden=false;
      picker.querySelector('span').hidden=true;
      search.addEventListener('input',()=>{
        const term=search.value.trim().toLowerCase();
        const matches=people.filter(p=>p.text.toLowerCase().includes(term));
        prompt.text=matches.length?'Choose a classmate ('+matches.length+')':'No matches. Try another name.';
        select.replaceChildren(prompt,...matches);
        select.value='';
      });
    }
    const screen=root.querySelector('[data-screen]');
    if(screen){
      if(!document.fullscreenEnabled) screen.hidden=true;
      else screen.addEventListener('click',()=>document.fullscreenElement?document.exitFullscreen():(demo?screen.closest('.py-stage'):document.documentElement).requestFullscreen());
    }
  }
  bind();
  setInterval(tick,200);
  document.addEventListener('fullscreenchange',()=>{
    const button=root.querySelector('[data-screen]');
    if(button)button.textContent=document.fullscreenElement?'Exit full screen':'Full screen';
  });
  let dirty=false, timer;
  root.addEventListener('input',()=>{dirty=true});
  root.addEventListener('submit',event=>{
    const form=event.target;
    const pick=form.querySelector('[name=pick]');
    const second=form.elements.second;
    if(second && second.value===form.elements.first.value){
      event.preventDefault(); second.focus(); alert('Choose two different classmates.'); return;
    }
    if(pick && form.querySelectorAll('[name=pick]:checked').length<2){
      event.preventDefault(); pick.focus(); alert('Choose at least two finalists.'); return;
    }
    if(form.dataset.confirm && !confirm(form.dataset.confirm)){event.preventDefault();return;}
    if(demo){
      event.preventDefault();
      if(deadline && Date.now()>=deadline){tick();return;}
      demo.submit(new FormData(form));
      refresh();
    }
  });
  ${preview?String.raw`
    root.addEventListener('click',event=>{
      const link=event.target.closest('a[href^="/poty/demo?view="]');
      if(!link)return;
      event.preventDefault();
      if(document.fullscreenElement)document.exitFullscreen();
      demo.navigate(new URL(link.href));
      refresh();
    });
`:String.raw`
  const screen=root.querySelector('[data-screen]');
  const note=root.querySelector('.py-update');
  const hold=root.querySelector('[data-hold]');
  if(hold)setTimeout(()=>location.reload(),Number(hold.dataset.hold)+150);
  if(screen){
    const fallback=img=>{if(img?.matches?.('.ps-face img'))img.hidden=true;};
    root.addEventListener('error',event=>fallback(event.target),true);
    root.querySelectorAll('.ps-face img').forEach(img=>{if(img.complete&&!img.naturalWidth)fallback(img)});
    root.addEventListener('click',event=>{
      const show=root.querySelector('.ps-show');
      if(event.target.closest('[data-bars]')){
        const scores=show.classList.toggle('show-bars');
        event.target.textContent=scores?'Show winner':'Show scores';
      }
      if(event.target.closest('[data-replay]')){
        show.classList.remove('show-bars');
        const bars=show.querySelector('[data-bars]');
        if(bars)bars.textContent='Show scores';
        const reveal=show.querySelector('.ps-reveal');
        reveal.replaceWith(reveal.cloneNode(true));
      }
    });
  }
  if(location.pathname==='/poty'&&!location.hash&&root.querySelector('#poty [data-countdown]')&&root.querySelector('input[name=action][value=vote]'))
    root.querySelector('#poty')?.scrollIntoView();
  async function read(url){
    const cancel=new AbortController();
    const timeout=setTimeout(()=>cancel.abort(),8000);
    let r;
    try{r=await fetch(url,{cache:'no-store',signal:cancel.signal});}
    finally{clearTimeout(timeout);}
    if(r.redirected && new URL(r.url).pathname==='/signin'){location.reload();throw Error();}
    if(!r.ok||r.redirected) throw Error();
    return r;
  }
  let polling=false;
  async function poll(){
    if(document.hidden) return;
    try{
      const sent=Date.now();
      const {stamp,remaining,active}=await (await read('/poty/state')).json();
      const sync=()=>clock(active ? Math.max(1,remaining-(Date.now()-sent)/2) : 0);
      sync();
      if(active && location.pathname==='/poty' && (dirty || root.querySelector('details[open]')) &&
          (!root.querySelector('#poty [data-countdown]') || Number(root.querySelector('#poty')?.dataset.current)!==active)){
        const live='/poty?id='+active+'#poty';
        if(note.dataset.active!==String(active)){
          const link=document.createElement('a');
          link.href=live;
          link.textContent='Live vote now · Open ballot →';
          link.style.color='inherit';
          note.replaceChildren(link);
          note.dataset.active=String(active);
        }
        note.hidden=false;
        return;
      }
      delete note.dataset.active;
      if(String(stamp)===root.dataset.stamp){note.hidden=true;return;}
      const [round,total]=String(stamp).split('-');
      if(round===root.dataset.stamp.split('-')[0] && /^\d+$/.test(total)){
        note.hidden=true;
        for(const counter of root.querySelectorAll('[data-turnout]')){
          counter.textContent=total+(total==='1'?' vote':' votes')+' cast';
        }
        root.dataset.stamp=stamp;
        return;
      }
      if(screen){
        // Keep the document and its full-screen session while updating the stage.
        const page=new DOMParser().parseFromString(await (await read(location.href)).text(),'text/html');
        const fresh=page.querySelector('.py-stage');
        if(!fresh) throw Error();
        note.hidden=true;
        fresh.querySelector('.py-stage-controls').remove();
        screen.closest('.py-stage').replaceChildren(screen.parentElement,...fresh.children);
        root.dataset.stamp=page.querySelector('.py').dataset.stamp;
        sync();
      } else if(location.pathname==='/poty'&&active&&!dirty){
        // A new round takes a waiting phone straight to the ballot, even from an old award URL.
        location.replace('/poty?id='+active+'#poty');
      } else if(root.querySelector('#poty [data-countdown]')&&root.querySelector('input[name=action][value=vote]')&&!active){
        location.reload();
      } else if(dirty || root.querySelector('details[open],input:focus,select:focus,textarea:focus')){
        note.innerHTML='New activity. <button type="button">Discard edits &amp; refresh</button>';
        note.querySelector('button').onclick=()=>location.reload();
        note.hidden=false;
      } else location.reload();
    }catch{
      delete note.dataset.active;
      note.textContent='Live updates paused. Reconnecting…';
      note.hidden=false;
    }
  }
  async function loop(){
    if(polling)return;
    polling=true;
    try{await poll();}finally{polling=false;}
    timer=setTimeout(loop,deadline?2200:1600);
  }
  loop();
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){clearTimeout(timer);loop();}});
  window.addEventListener('pageshow',e=>{if(e.persisted){clearTimeout(timer);loop()}});
`}
})();
`;
export const potyClient=client(false);
export const potyDemoClient=client(true);

