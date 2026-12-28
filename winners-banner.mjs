// The rolling winners banner on Home. POTY winners come from awards a host has revealed.
// T-Nite placings are fixed here because the site has no record of the judges' result.
import {potyWinners} from './poty.mjs';

const tniteResults=[['Winners','A'],['Runners Up','B'],['Third Place','D']];

export async function winnersBanner({all,awards,tnite,portraitSQL,seedJoin,pilot,e}) {
  const poty=awards?await potyWinners(all):[];
  const ids=[...new Set(poty.flatMap(a=>a.winners.flatMap(w=>w.members.map(m=>m.id))))];
  const portraits=new Map(ids.length?(await all(`SELECT r.id,${portraitSQL} AS portrait FROM roster r ${seedJoin}
    WHERE r.id IN (SELECT value FROM json_each(?))`,+pilot,JSON.stringify(ids))).map(r=>[r.id,r.portrait]):[]);
  const face=({id,name})=>portraits.get(id)?`<img src="/media/${e(portraits.get(id))}?w=256" alt="" decoding="async">`:
    `<span>${e(name.trim().split(/[\s.]+/).slice(0,2).map(part=>[...part][0]||'').join(''))}</span>`;
  // The second copy only fills the loop, so it stays out of the tab order and away from screen readers.
  const cards=copy=>{
    const wrap=(href,cls,body)=>`<li>${href?`<a class="win-card ${cls}" href="${href}"${copy?' tabindex="-1"':''}>${body}</a>`:`<div class="win-card ${cls}">${body}</div>`}</li>`;
    return wrap(tnite?'/tnite':'','win-tnite',`<span class="win-text"><small>TNite Wars 2026</small>
        <span class="win-places">${tniteResults.map(([place,section])=>`<span><b aria-hidden="true">${section}</b><span>${place}<strong>Section ${section}</strong></span></span>`).join('')}</span></span>`)+
      poty.map(({id,title,winners})=>{
        const members=winners.flatMap(w=>w.members).slice(0,2);
        return wrap('/poty?id='+id+'#poty','',`<span class="win-faces" aria-hidden="true">${members.length?members.map(face).join(''):'<span>★</span>'}</span>
          <span class="win-text"><small>POTY Award${winners.length>1?' · Joint winners':''}</small><span class="win-title">${e(title)}</span>
          <strong>${winners.map(w=>e(w.label)).join(' and ')}</strong></span>`);
      }).join('');
  };
  return `<section class="winners" aria-labelledby="winners-title">
    <div class="win-head"><h2 id="winners-title">Our winners</h2><button type="button" data-winners-toggle hidden>Pause</button></div>
    <div class="win-strip" data-winners tabindex="0" role="region" aria-label="Reunion winners. Swipe or use the arrow keys to browse">
      <ul>${cards(false)}</ul><ul aria-hidden="true" data-winners-copy hidden>${cards(true)}</ul>
    </div></section>`;
}

export const winnersCSS=`
.winners{background:#0e2f45;color:#faf5e9;border-block:1px solid #e4c08a66;padding:.8rem 0 1.1rem;overflow:hidden}
.win-head{display:flex;align-items:center;justify-content:space-between;gap:1rem;padding:0 max(clamp(1rem,4vw,5vw),calc((100vw - 1320px)/2))}
.win-head h2{margin:0;font:650 clamp(1.35rem,3vw,2rem)/1.2 var(--serif);color:#e4c08a}
.win-head button{margin:0;min-height:44px;padding:.3rem .9rem;background:none;border:1px solid #e4c08a88;color:#faf5e9;font-size:.9rem}
.win-head button:hover{background:#ffffff1a}
.win-strip{display:flex;overflow-x:auto;scrollbar-width:none;margin-top:.6rem}
.win-strip::-webkit-scrollbar{display:none}
.win-strip:focus-visible{outline-offset:-3px}
.win-strip ul{display:flex;flex:none;min-width:100%;gap:.8rem;margin:0;padding:0 0 0 .8rem;list-style:none}
.win-strip ul[hidden]{display:none}
.win-strip li{display:flex;flex:none}
.win-card{display:flex;align-items:center;gap:.85rem;max-width:min(21rem,84vw);padding:.75rem 1.1rem .75rem .75rem;border:1px solid #e4c08a55;border-radius:var(--r);background:#ffffff0f;color:#faf5e9;text-decoration:none;line-height:1.25}
a.win-card:hover{background:#ffffff1f;color:#faf5e9}
a.win-card:focus-visible{outline-offset:-3px}
.win-faces{display:flex;flex:none}
.win-faces>*{display:grid;place-items:center;width:4.2rem;height:5rem;aspect-ratio:auto;object-fit:cover;object-position:50% 30%;border:2px solid #e4c08a;border-radius:50% 50% 4px 4px / 42% 42% 4px 4px;background:#1f4e6e;color:#e4c08a;font-size:1.8rem}
.win-faces>*+*{margin-left:-1.3rem}
.win-text{min-width:0;overflow-wrap:anywhere}
.win-text>small{display:block;margin-bottom:.2rem;font:600 .74rem/1.3 var(--sans);letter-spacing:.08em;text-transform:uppercase;color:#e4c08a}
.win-title{display:block;font-size:.98rem}
.win-card strong{display:block;font:650 1.2rem/1.2 var(--serif)}
.win-tnite{max-width:none;padding:.75rem 1.1rem}
.win-places{display:flex;gap:1.1rem}
.win-places>span{display:flex;align-items:center;gap:.5rem;font-size:.86rem;white-space:nowrap}
.win-places b{display:grid;place-items:center;width:2.4rem;height:2.4rem;border:2px solid #e4c08a;border-radius:50%;font:700 1.25rem var(--serif);color:#e4c08a}
.win-places>span:first-child b{background:#e4c08a;color:#0e2f45}
@media(max-width:600px){.win-places{flex-direction:column;gap:.35rem}.win-places b{width:1.9rem;height:1.9rem;font-size:1rem}.win-places>span>span{display:flex;gap:.45rem;align-items:baseline}.win-places strong{font-size:1.05rem}}
`;

// Placed in /social.js by social.mjs. Scrolls the strip itself, so a swipe always works and
// without JavaScript, or with reduced motion, the strip is still a normal scrolling row.
export const winnersClient=String.raw`
  const winners=document.querySelector('[data-winners]');
  if(winners){
    const list=winners.firstElementChild,copy=winners.querySelector('[data-winners-copy]'),toggle=document.querySelector('[data-winners-toggle]');
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    let paused=reduced.matches,held=0,hover=false,touching=false,position=0,last=0;
    const label=()=>{toggle.textContent=paused?'Play':'Pause';toggle.setAttribute('aria-label',(paused?'Play':'Pause')+' the winners banner');};
    const hold=()=>{held=performance.now()+2500;};
    copy.hidden=false;toggle.hidden=false;label();
    toggle.addEventListener('click',()=>{paused=!paused;held=0;label();});
    reduced.addEventListener('change',()=>{paused=reduced.matches;label();});
    winners.addEventListener('pointerenter',event=>{hover=event.pointerType==='mouse';});
    winners.addEventListener('pointerleave',()=>{hover=false;});
    winners.addEventListener('touchstart',()=>{touching=true;},{passive:true});
    for(const name of ['touchend','touchcancel'])winners.addEventListener(name,()=>{touching=false;hold();},{passive:true});
    for(const name of ['wheel','keydown'])winners.addEventListener(name,hold,{passive:true});
    const frame=now=>{
      const elapsed=Math.min(now-last,100);last=now;
      const width=list.offsetWidth;
      if(paused||hover||touching||now<held||winners.querySelector(':focus-visible')||winners.matches(':focus-visible'))position=winners.scrollLeft;
      else if(width){
        // Follow a swipe that is still gliding, but keep the fraction a browser may round away.
        if(Math.abs(winners.scrollLeft-position)>2)position=winners.scrollLeft;
        position+=elapsed*.045;
        if(position>=width)position-=width;
        winners.scrollLeft=position;
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
`;
