import {demoSource} from './poty-demo.mjs';
// Wrangler may emit __name calls inside the two serialised functions.
const client=preview=>String.raw`
(()=>{
  const root=document.querySelector('.py');
  ${preview?'const __name = fn => fn; const demo='+demoSource+';':'const demo=null;'}
  function refresh(){
    root.innerHTML=demo.html();
    bind();
    (root.querySelector('#poty,.py-stage')||root).scrollIntoView({block:'start'});
  }
  function bind(){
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
  document.addEventListener('fullscreenchange',()=>{
    const button=root.querySelector('[data-screen]');
    if(button)button.textContent=document.fullscreenElement?'Exit full screen':'Full screen';
  });
  let dirty=false, stopped=false, timer;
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
  async function read(url){
    const r=await fetch(url,{cache:'no-store'});
    if(!r.ok||r.redirected) throw Error();
    return r;
  }
  async function poll(){
    if(document.hidden || stopped) return;
    try{
      const {stamp}=await (await read('/poty/state')).json();
      note.hidden=true;
      if(String(stamp)===root.dataset.stamp) return;
      const [round,total]=String(stamp).split('-');
      if(round===root.dataset.stamp.split('-')[0] && /^\d+$/.test(total)){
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
        fresh.querySelector('.py-stage-controls').remove();
        screen.closest('.py-stage').replaceChildren(screen.parentElement,...fresh.children);
        root.dataset.stamp=page.querySelector('.py').dataset.stamp;
      } else if(dirty || root.querySelector('details[open],input:focus,select:focus,textarea:focus')){
        note.innerHTML='New activity. <button type="button">Discard edits &amp; refresh</button>';
        note.querySelector('button').onclick=()=>location.reload();
        note.hidden=false;
        stopped=true;
      } else location.reload();
    }catch{
      note.textContent='Live updates paused. Reconnecting…';
      note.hidden=false;
    }
  }
  async function loop(){
    await poll();
    timer=setTimeout(loop,5000);
  }
  timer=setTimeout(loop,5000);
  window.addEventListener('pageshow',e=>{if(e.persisted){clearTimeout(timer);loop()}});
`}
})();
`;
export const potyClient=client(false);
export const potyDemoClient=client(true);
