import {groups} from './poty.mjs';
import {renderPoty} from './poty-view.mjs';
import {potyCSS} from './poty-style.mjs';

// No member records enter this model. The same fixture drives the review page and each sample.
const people=[
  ['Anaya Vora','AV','3'],['Kabir Bediwal','Case King','9'],['Meera Kamat','Momo','7'],
  ['Nikhil Suri','Niks','8'],['Rhea Menon','Ray','3'],['Vihaan Lal','VL','9']
].map(([name,nickname,dorm],i)=>({id:i+1,name,nickname,dorm}));
const title='Sabse Gyaani';
const ballots=[28,19,14];
export const demoSummary={title,names:people.slice(0,3).map(p=>p.name),votes:ballots.reduce((s,n)=>s+n,0)};

function rehearsal(groups,people,title,ballots,render,start) {
  const steps=[
    ['draft','Draft','host','draft'],['nominate','Nominate','play','nominations'],
    ['host','Host inbox','host','nominations'],['shortlist','Shortlist','host','shortlist'],
    ['vote','Vote','play','voting'],['sealed','Sealed','play','closed'],
    ['reveal','Results','play','revealed'],['stage','Projector','stage','revealed']
  ];
  const label=key=>key.split(':').map(id=>people[id-1].name).join(' & ');
  function nominees(pair){
    return (pair?[
      ['1:5',12,'One started the CP. The other always had the supporting exhibit.'],
      ['2:4',9,'Roommates in 2006. Still sharing a Netflix account.'],
      ['3:6',4,'Twenty years later they’re still finishing each other’s case analyses.']
    ]:[
      ['1',16,'Had a framework for choosing a midnight snack at Rambhai’s.'],
      ['2',11,'Read the case, the footnotes and the annual reports of all three competitors.'],
      ['3',9,'Could explain game theory with two cups of chai and a biscuit.'],
      ['4',6,'Once corrected the answer key. The prof agreed.']
    ]).map(([key,nominations,reason],i)=>({key,label:label(key),nominations,reasons:[reason],selected:i<3}));
  }
  function award(id,group,title,description,phase,kind='single'){
    const a={id,group:groups[group],title,description,phase,kind,version:1,total:0,candidates:[]};
    if(kind.startsWith('dorm')){
      a.candidates=[[3,16,20],[7,18,25],[9,12,20]].map(([d,n,size])=>({
        label:'Dorm '+d+' · '+n+' of '+size+' attending',votes:kind==='dorm_pct'?100*n/size:n
      }));
      score(a);
    } else if(phase!=='draft'){
      a.candidates=nominees(kind==='pair');
      if(['voting','closed','revealed'].includes(phase))poll(a,a.candidates.slice(0,3));
    }
    return a;
  }
  function score(a){
    const high=Math.max(...a.candidates.map(c=>c.votes));
    for(const c of a.candidates)c.winner=c.votes===high;
  }
  function poll(a,picks){
    a.deadline=Date.now()+60000;
    a.candidates=picks;
    a.total=0;
    picks.forEach((c,i)=>{c.votes=ballots[i]||5;a.total+=c.votes;});
    score(a);
  }
  const [preset,,initialView,phase]=steps.find(s=>s[0]===start)||steps[2];
  let view=initialView,focus=1,notice='';
  const main=award(1,0,title,'Has a view on everything. Occasionally even before the case is distributed.',phase);
  if(['nominations','shortlist'].includes(phase)){
    const first=main.candidates[0],reason='Had a five-point rebuttal ready before the cold call ended.';
    main.mine={key:first.key,label:first.label,reason};
    first.reasons.push(reason);
    first.nominations++;
  }
  let awards=[main,
    award(2,0,'Fevicol ka Jod','The person who kept this batch together across time zones and phone upgrades.','nominations'),
    {...award(3,0,'Most Likely to Go Viral','One voice note away from a million forwards.','draft'),prepared:nominees(false).slice(0,3)},
    award(5,1,'Laila Majnu','The duo whose story deserves its own Hindi movie.','nominations','pair'),
    award(7,2,'Benjamin Button','Somehow looks younger at every reunion.','shortlist'),
    award(11,3,'Creative Ustaad','Turns a blank canvas, a mic or a camera into pure magic.','revealed'),
    award(18,4,'Best Dorm by Turnout','Highest share of the dorm on the confirmed reunion list.','draft','dorm_pct'),
    award(19,4,'Best Dorm by Headcount','Most confirmed classmates from one dorm.','revealed','dorm_count'),
    award(20,4,'Asli T-Nite Champions','The winning section, as called by the T-Nite judges.','draft','section')
  ];
  let projected=main;
  function html(){
    const visible=awards.filter(a=>view==='host'||a.phase!=='draft');
    const active=awards.find(a=>a.phase==='voting');
    if(active)active.remaining=Math.max(0,Math.ceil((active.deadline-Date.now())/1000));
    const current=view==='stage'?(active||projected):visible.find(a=>a.id===focus)||visible[0];
    const step=steps.find(([key,,v,p])=>p===current?.phase && (view==='stage'?key==='stage':v===view)) ||
      steps.find(([key,,,p])=>key!=='stage'&&p===current?.phase);
    const nav=steps.map(([key,text],i)=>`<a href="/poty/demo?step=${key}"${key===(view==='stage'?'stage':step?.[0])?' aria-current="step"':''}><span>0${i+1}</span> ${text}</a>`).join('');
    const body=render({demo:true,host:true,view,focus:current?.id,people,groups,awards:visible,notice});
    const sample=current?.candidates||[];
    const summary={
      draft:current?.prepared?.length?current.prepared.length+' preloaded · Start a 60-second vote':'Review the draft and preload nominees',
      nominations:view==='host'?sample.reduce((n,c)=>n+c.nominations,0)+' nominations · '+sample.length+' contenders':current?.mine?'Your nomination · '+current.mine.label:'Choose your nominee',
      shortlist:view==='host'?sample.length+' contenders · Choose the finalists':'The hosts are choosing finalists',
      voting:sample.length+' finalists · '+current?.total+' votes cast',
      closed:view==='host'?'Preview the sealed result':'Result sealed · Awaiting reveal',
      revealed:'Winner · '+sample.filter(c=>c.winner).map(c=>c.label).join(' & ')
    }[current?.phase];
    return `<div class="py-demo" id="preview">
      <div class="py-top"><strong>POTY preview</strong><div><a href="/reunion/review">← Organiser review</a> · <a href="/poty/host">Exit to real host controls →</a></div></div>
      <p>Fictional names, nominations and votes. Switch roles below to keep your changes. Each preview starts fresh.</p>
      <div class="py-previews" role="navigation" aria-label="Sample rounds">${nav}</div>
      ${summary&&view!=='stage'?`<a class="py-skip" href="#poty">${summary} ↓</a>`:''}
      <noscript>Turn on JavaScript to try the controls. The previews above work without it.</noscript>
    </div>${body}`;
  }
  function navigate(url){
    view=url.searchParams.get('view');
    focus=Number(url.searchParams.get('id'));
    notice='';
  }
  function change(f){
    const action=f.get('action');
    const a=awards.find(b=>b.id===Number(f.get('id')));
    if(action==='create'||action==='edit'){
      const name=f.get('title').trim();
      if(!name||awards.some(b=>b!==a&&b.title.toLowerCase()===name.toLowerCase()))return 'Enter a unique award title.';
      const b=award(a?.id||Math.max(20,...awards.map(b=>b.id))+1,groups.indexOf(f.get('group')),name,f.get('description'),'draft',f.get('kind'));
      if(a)Object.assign(a,b);else awards.push(b);
      focus=b.id;
      return 'Sample draft saved.';
    }
    if(action==='archive'){
      awards=awards.filter(b=>b!==a);
      return 'Sample draft removed.';
    }
    if(action==='openAll'){
      const drafts=awards.filter(b=>b.phase==='draft'&&!b.prepared?.length&&['single','pair'].includes(b.kind));
      for(const b of drafts){b.phase='nominations';b.candidates=nominees(b.kind==='pair');}
      focus=drafts[0].id;
      return 'Nominations opened with sample entries.';
    }
    focus=a.id;
    if(action==='prepare'){
      const key=[f.get('first'),f.get('second')].filter(Boolean).sort((x,y)=>x-y).join(':');
      a.prepared??=[];
      if(a.prepared.some(c=>c.key===key))return 'Already on this ballot.';
      a.prepared.push({key,label:label(key)});
      return 'Sample nominee added.';
    }
    if(action==='unprepare'){
      a.prepared=a.prepared.filter(c=>c.key!==f.get('key'));
      return 'Sample nominee removed.';
    }
    if(action==='nominate'||action==='withdraw'){
      if(a.mine){
        const c=a.candidates.find(c=>c.key===a.mine.key);
        if(!--c.nominations)a.candidates.splice(a.candidates.indexOf(c),1);
        if(a.mine.reason)c.reasons.splice(c.reasons.lastIndexOf(a.mine.reason),1);
        a.mine=null;
      }
      if(action==='withdraw')return 'Sample nomination withdrawn.';
      const key=[f.get('first'),f.get('second')].filter(Boolean).sort((x,y)=>x-y).join(':');
      let c=a.candidates.find(c=>c.key===key);
      if(!c){c={key,label:label(key),reasons:[],nominations:0,selected:false};a.candidates.push(c);}
      const reason=f.get('reason').trim();
      if(reason)c.reasons.push(reason);
      c.nominations++;
      a.mine={key,label:c.label,reason};
      return 'Sample nomination saved. Switch to Host to review the entries.';
    }
    if(action==='vote'){
      if(a.choice)a.candidates.find(c=>c.key===a.choice).votes--;else a.total++;
      a.choice=f.get('key');
      a.candidates.find(c=>c.key===a.choice).votes++;
      score(a);
      return 'Sample vote saved. Switch to Host to close voting.';
    }
    const next=action==='start'?'voting':f.get('next');
    if(next==='nominations'&&a.phase==='draft')a.candidates=nominees(a.kind==='pair');
    if(next==='voting'){
      if(awards.some(b=>b.phase==='voting'))return 'Close the other sample vote first.';
      poll(a,action==='start'?a.prepared.map(c=>({...c})):a.candidates.filter(c=>f.getAll('pick').includes(c.key)));
    }
    if(a.kind==='section'&&next==='closed'){
      const section=f.get('section');
      if(!['A','B','C','D'].includes(section))return 'Choose a section.';
      a.candidates=[{label:'Section '+section,winner:true}];
    }
    a.phase=next;
    if(['voting','closed','revealed'].includes(next))projected=a;
    return {nominations:'Sample nominations received.',shortlist:'Choose the finalists below.',voting:'Sample votes added. Switch to Participate to cast yours.',closed:'Result sealed. Only the host can preview it.',revealed:'Sample winner announced. Try Projector to see the big screen.'}[next];
  }
  function expire(){
    const active=awards.find(a=>a.phase==='voting');
    if(!active)return false;
    active.phase='closed';
    projected=active;
    notice=view==='host'?'Time’s up. Only the hosts can see the result until the reveal.':'';
    return true;
  }
  return {html,navigate,expire,submit(f){notice=change(f);},preset};
}

export function potyDemo(u){
  const demo=rehearsal(groups,people,title,ballots,renderPoty,u.searchParams.get('step'));
  return `<style>${potyCSS}</style><div class="py" data-demo="${demo.preset}">${demo.html()}</div><script src="/poty/demo.js" defer></script>`;
}
export const demoSource=`(${rehearsal})(...${JSON.stringify([groups,people,title,ballots])},(${renderPoty}),root.dataset.demo)`;
