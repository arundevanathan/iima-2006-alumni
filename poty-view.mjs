import {projector,projectorCSS} from './poty-stage.mjs';
import {potyCSS, potyBannerCSS} from './poty-style.mjs';

// Self-contained so the isolated rehearsal can render the same components in the browser.
export function renderPoty(model) {
const demo = model?.demo;
const e = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const hidden = (name,value) => `<input type="hidden" name="${name}" value="${e(value)}">`;
const phases = {draft:'Draft',early:'Vote or nominate',nominations:'Nominations open',shortlist:'Shortlisting',voting:'Vote now',closed:'Awaiting reveal',revealed:'Results'};
const kinds = {single:'One classmate',pair:'A pair of classmates',dorm_pct:'Dorm · attendance percentage',dorm_count:'Dorm · number attending',section:'Section · host’s pick'};
const popular = a => ['pair','single'].includes(a.kind);
const count = (n,s) => n+' '+s+(n===1?'':'s');
const turnout = a => `<span data-turnout>${count(a.total,'vote')} cast</span>`;
const countdown = a => `<div class="py-timer" role="timer"><span data-countdown>${e(a.remaining??60)}</span> seconds left</div>`;
const audience=demo?'Sample vote':model?.live?'Entire batch':'Organiser trial';
const confirmStart='Start 60-second vote? '+audience+' · The poll closes automatically.';
const path = view => demo ? '/poty/demo?view='+view : view === 'play' ? '/poty' : '/poty/'+view;
const star = '<span aria-hidden="true">★</span>';
const miniature = `<span class="py-mini" aria-hidden="true">${star.repeat(5)}</span>`;
const caption = 'Twenty years on. The awards are back. So are the opinions.';
function form(view,a,action,body,label,confirm='') {
  return `<form ${demo?'method="dialog" action="/poty/demo"':'method="post" action="/poty/action"'}${confirm?' data-confirm="'+e(confirm)+'"':''}>
    ${model.live&&!demo?hidden('audience','batch'):''}${hidden('view',view)}${hidden('action',action)}${a?hidden('id',a.id)+hidden('version',a.version):''}
    ${body}<button type="submit">${e(label)}</button></form>`;
}
const hostForm = (...args) => form('host',...args);
const step = (a,next,label,body='',confirm='') => hostForm(a,'phase',hidden('next',next)+body,label,confirm);
const options = (entries,selected) => entries.map(([key,label]) => `<option value="${e(key)}"${key===selected?' selected':''}>${e(label)}</option>`).join('');
function editor(groups,a) {
  return `<details class="py-edit"><summary>${a?'Edit award':'+ Add award'}</summary>
    ${hostForm(a,a?'edit':'create',`
      <label>Award title<input name="title" required maxlength="60" value="${e(a?.title)}"></label>
      <label>Description<textarea name="description" maxlength="180" rows="2">${e(a?.description)}</textarea></label>
      <label>Category<select name="group">${options(groups.map(g=>[g,g]),a?.group)}</select></label>
      <label>Awarded to<select name="kind">${options(Object.entries(kinds).filter(([key])=>!a?.prepared?.length||key===a.kind),a?.kind)}</select></label>`,a?'Save changes':'Create draft')}
    ${a?hostForm(a,'archive','','Archive award','Remove “'+a.title+'” from the awards?'):''}
    </details>`;
}

function candidate(c,kind,showReasons=false) {
  return `<span class="py-person"><b>${e(c.label)}</b>${showReasons?`<small>${count(c.nominations,'nomination')}</small>
    ${c.reasons.map(r=>`<span class="py-reason">“${e(r)}”</span>`).join('')}`:''}</span>`;
}
function results(a,showScores) {
  const scored = c => showScores && c.votes != null;
  return `<div class="py-scores">${[...a.candidates].sort((a,b)=>showScores ? (b.votes-a.votes) : 0).map(c=>
    `<div class="py-row${showScores && c.winner?' py-win':''}">
      ${showScores && c.winner?star:''}${candidate(c,a.kind)}
      ${scored(c)?`<strong>${popular(a)?count(c.votes,'vote'):e(c.votes)+(a.kind==='dorm_pct'?'%':'')}</strong>`:''}</div>`).join('')}</div>`;
}
function outcome(a,preview=false) {
  const winners=a.candidates.filter(c=>c.winner);
  return `${preview?'<p>Host preview · Results stay hidden until you reveal them.</p>':''}
    <div class="py-medal"><div class="py-kicker">${star} ${winners.length>1?'Joint winners':winners.length?'Winner':'No winner'} ${star}</div>
    ${winners.map(c=>`<div>${e(c.label)}</div>`).join('')}</div>
    ${a.kind==='section'?'':results(a,true)}`;
}
function prepare(a) {
  const entries=a.prepared||[];
  const pair=a.kind==='pair';
  return `<div class="py-prepare">
    <b>Preload ${pair?'pairs':'nominees'} · ${entries.length}</b>
    <p>Add at least two ${pair?'pairs':'classmates'} to skip nominations and go straight to a 60-second vote.</p>
    ${entries.map(c=>`<div class="py-row">${candidate(c,a.kind)}${hostForm(a,'unprepare',hidden('key',c.key),'Remove')}</div>`).join('')}
    ${entries.length>=2?hostForm(a,'start',`<p class="py-kicker">${audience} · ${entries.length} finalists</p>`,'Start 60-second vote',confirmStart):''}
    ${hostForm(a,'prepare',pickers(model.people||[],a),pair?'Add pair':'Add nominee')}
    </div>${entries.length?'':step(a,'nominations','Open nominations','<p>Or invite nominations and choose the finalists later.</p>')}`;
}
function manage(groups,a) {
  if (a.phase==='early' && !a.presenting) return hostForm(a,'present',
    '<p>Show the award and nominees first. Start the 60-second vote when you’re ready.</p>',
    'Show on projector')+results(a,false);
  if (a.phase==='early') return hostForm(a,'start',
    `<p><b>${count(a.total,'early vote')} · ${count(a.candidates.length,'nominee')}</b> · <a href="${jump('host',a.id)}">Refresh</a></p>
    <p>Introduce the nominees now. Starting the timer closes nominations and keeps all early votes.</p>`,
    'Start 60-second vote','Close nominations and start the 60-second round for “'+a.title+'”? Early votes count.')+results(a,false);
  if (a.phase==='revealed') return (model.live?'<p class="py-note">Allow 10 seconds for the projector reveal before starting the next round.</p>':'') + outcome(a);
  if (a.phase==='closed'&&popular(a)&&a.total===0)return hostForm(a,'restart',`<p>No votes came in. Restart with the same finalists.</p>${results(a,false)}<p class="py-kicker">${audience}</p>`,'Restart 60-second vote',confirmStart);
  if (a.phase==='closed') return step(a,'revealed','Reveal winner',model.live?'<p>Ready for the countdown? The projector will announce the winner first.</p>':'', demo?'Reveal this sample result?':model.live?'Start the projector reveal for the entire batch?':'Publish the result for “'+a.title+'” for the five organisers?')+outcome(a,true);
  if (a.phase==='draft') {
    let start;
    if (popular(a)) start=prepare(a);
    else if(a.kind==='section') start=step(a,'closed','Lock winner',`<label>Winning section<select required name="section"><option value="">Select a section</option>${options(['A','B','C','D'].map(s=>[s,'Section '+s]))}</select></label>`,'Lock this section as the winner? You can reveal it separately.');
    else start=step(a,'closed','Lock attendance',`<p>${demo?'These standings use sample RSVPs.':'These standings use current reunion RSVPs.'} Lock the figures before the reveal.</p>`,'Freeze attendance for this award? Later RSVP changes will be excluded.') + results(a,true);
    return start+editor(groups,a);
  }
  if(a.phase==='voting') return countdown(a)+`<p><b>${turnout(a)}.</b> Voting closes automatically. Only you and the other hosts can see the result until the reveal.</p>`+
    (a.total===0&&!(model.live&&a.prepared?.length)?step(a,'shortlist','Cancel empty vote','','Cancel this poll before anyone votes?'):'')+
    (demo?step(a,'closed','Close sample vote'):'')+results(a,false);
  const entries=a.candidates;
  const shortlist=a.phase==='shortlist';
  const list=entries.map(c=>shortlist ?
    `<label class="py-row"><input type="checkbox" name="pick" value="${e(c.key)}"${c.selected?' checked':''}>${candidate(c,a.kind,true)}</label>` :
    `<div class="py-row">${candidate(c,a.kind,true)}</div>`).join('');
  if(shortlist) return step(a,'voting','Start 60-second vote',`<p>Choose at least two finalists. Only one poll can run at a time.</p>${list}<p class="py-kicker">${audience}</p>`,confirmStart) + step(a,'nominations','Reopen nominations');
  return `<p><a href="${jump('host',a.id)}">Refresh nominations</a> · ${count(entries.length,'distinct '+(a.kind==='pair'?'pair':'nominee'))}. ${entries.length<2?'Two or more are needed for a vote.':''}</p>
    ${entries.length>=2?step(a,'shortlist','Close nominations & shortlist','', 'Stop accepting nominations for “'+a.title+'”?'):''}
    ${entries.length?'':step(a,'draft','Return to draft')}${list}`;
}
function pickers(people,a) {
  const current=a.mine?.key.split(':')||[];
  const person=(name,label)=>`<div class="py-picker"><label hidden>${label}<input type="search" autocomplete="off" placeholder="Filter by name, nickname or dorm"></label>
    <label><span>${label}</span><select aria-label="${label}"  name="${name}" required>
    <option value="">Choose a classmate</option>${options(people.map(p=>[p.id,[p.name,p.nickname,p.dorm?(/^\d+$/.test(p.dorm)?'Dorm ':'')+p.dorm:''].filter(Boolean).join(' · ')]).map(([id,text])=>[String(id),text]),current[name==='first'?0:1])}</select></label></div>`;
  const pair=a.kind==='pair';
  return person('first',pair?'First classmate':'Your nominee')+(pair?person('second','Second classmate'):'');
}
function nominate(people,a) {
  const pair=a.kind==='pair';
  const nomination=form('play',a,'nominate',pickers(people,a)+
    `<label>Why ${pair?'this pair':'them'}? · Optional<textarea name="reason" maxlength="160" rows="2" placeholder="Tell the hosts in 160 characters or less.">${e(a.mine?.reason)}</textarea></label>`,
    a.mine?'Replace nomination':'Submit nomination');
  return a.mine?`<p class="py-saved">✓ Your nomination · <b>${e(a.mine.label)}</b></p>
    ${a.mine.reason?`<p>“${e(a.mine.reason)}”</p>`:''}
    <details><summary>Change nomination</summary>${nomination}${form('play',a,'withdraw','','Withdraw nomination','Withdraw your nomination?')}</details>`:nomination;
}
function earlyBallot(people,a) {
  const pair=a.kind==='pair';
  const add=a.mine?`<p class="py-saved">Your nomination · ${e(a.mine.label)}</p>`:
    `<details class="py-tools" style="display:block"><summary>+ Nominate ${pair?'another pair':'someone else'}</summary>
    <p>You can add one ${pair?'pair':'classmate'} for this award. Your nomination goes straight onto the ballot and can’t be withdrawn. Vote separately.</p>
    ${form('play',a,'nominate',pickers(people,a),pair?'Add pair to ballot':'Add nominee to ballot','Add this nomination to the batch ballot? It cannot be withdrawn.')}</details>`;
  const polls=model.awards.filter(popular).sort((x,y)=>model.groups.indexOf(x.group)-model.groups.indexOf(y.group));
  const index=polls.indexOf(a);
  const rest=polls.slice(index+1).concat(polls.slice(0,index));
  const next=rest.find(b=>b.phase==='early'&&!b.choice)||rest.find(b=>b.phase==='early');
  const voted=polls.filter(b=>b.choice).length;
  return `<p>Vote now or add a nomination. Your vote counts even if you miss the ceremony. You’ll have 60 seconds to vote or change your pick when this award comes up live.</p>
    ${form('play',a,'vote',
      hidden('advance','yes')+a.candidates.map(c=>`<label class="py-row"><input type="radio" name="key" required value="${e(c.key)}"${c.key===a.choice?' checked':''}>${candidate(c,a.kind)}</label>`).join(''),
      a.choice?'Update vote':'Cast vote')}
    ${add}
    <p><a href="${jump('play',a.id)}">Refresh nominees</a> · ${voted} of ${polls.length} voted</p>
    ${next?`<a class="py-note" href="${jump('play',next.id)}">Next award · ${e(next.title)} →</a>`:''}`;
}
function play(people,a) {
  switch(a.phase){
    case 'early': return earlyBallot(people,a);
    case 'nominations': return nominate(people,a);
    case 'shortlist': return '<p>Nominations are in. The hosts are picking the finalists.</p>';
    case 'voting': return countdown(a)+form('play',a,'vote',`
      <p>${a.choice?'✓ Your vote is saved. Change it before time runs out.':'Pick one nominee and tap Cast vote.'} · ${turnout(a)}</p>
      ${a.candidates.map(c=>`<label class="py-row"><input type="radio" name="key" required value="${e(c.key)}"${c.key===a.choice?' checked':''}>${candidate(c,a.kind)}</label>`).join('')}`,
      a.choice?'Update vote':'Cast vote');
    case 'closed': return (popular(a)&&a.total===0?'<p>No votes were cast. Watch for a new round.</p>':'<p>The result is sealed. Watch for the reveal.</p>')+(popular(a)?results(a,false):'');
    case 'revealed': return a.hold?`<p role="status" data-hold="${a.hold}">Watch the big screen! The winner will appear here in a few seconds.</p>`:outcome(a);
    default: return '<p>Nominations haven’t opened yet.</p>';
  }
}
const jump=(view,id)=>path(view)+(demo?'&id=':'?id=')+encodeURIComponent(id)+'#poty';
function stage(a) {
  const voting=a?.phase==='voting', revealed=a?.phase==='revealed', closed=a?.phase==='closed';
  const show=voting||closed||revealed;
  const winners=revealed?a.candidates.filter(c=>c.winner):[];
  return `<div class="py-stage">
    <div class="py-stage-controls"><a href="${demo?path('host')+'&amp;id='+(a?.id||0):'/poty'}">← ${demo?'Preview':'Awards'}</a><button type="button" data-screen>Full screen</button></div>
    <div class="py-kicker">${demo?'Preview · Sample data':'IIMA ’06'} &nbsp; ${star} &nbsp; POTY Awards</div>
    <h1>${show?e(a.title):'POTY Awards'}</h1>
    <p>${show?e(a.description):caption}</p>
    ${revealed?`<div class="py-kicker">${star} ${winners.length>1?'Joint winners':winners.length?'Winner':'No winner'} ${star}</div>
      ${winners.map(c=>`<div class="py-champ">${e(c.label)}</div>`).join('')}
      ${popular(a)?`<p>${count(a.total,'vote')} cast</p>`:''}`:
      voting||closed?`${voting?countdown(a):''}<div class="py-kicker">${voting?'Voting open · Vote on your phone':popular(a)&&a.total===0?'No votes · Awaiting restart':'Result sealed · Awaiting reveal'}${popular(a)?' · '+(voting?turnout(a):count(a.total,'vote')+' cast'):''}</div>
      ${popular(a)?results(a,false):miniature}`:miniature}
  </div>`;
}
function desk(m,a) {
  const {view,host,awards,groups}=m;
  const managing=view==='host';
  const status=b=>(b.phase==='voting'||b.phase==='early')&&b.choice?'✓ Voted':b.phase==='early'&&b.mine?'Nominated · Vote now':phases[b.phase];
  const drafts=awards.filter(b=>b.phase==='draft'&&popular(b)&&!b.prepared?.length);
  const live=awards.find(b=>b.phase==='voting');
  const links=groups.map(g=>awards.filter(b=>b.group===g));
  const tab=(v,label)=>`<a href="${path(v)}${v!=='stage'&&a&&a.phase!=='draft'?(demo?'&amp;id=':'?id=')+a.id:''}"${v===view?' aria-current="page"':''}>${label}</a>`;
  return `<div class="py-head">
    <div class="py-top"><div class="py-kicker">Sun, 27 Dec · 7:30 pm · Jaigarh Banquet</div>
    ${host?`<div class="py-tabs">${tab('play','Participate')}${tab('host','Host')}${tab('stage','Projector')}</div>`:''}</div>
    <h1>POTY Awards <i>(20 years later)</i></h1>
    <p>${awards.some(b=>b.phase==='early')?'Nominate or vote now. At the ceremony, each award gets a final 60-second vote. Only your last choice counts.':caption}</p>
    ${demo?'':host?`<small>${m.live?'Live for the batch · Host actions affect everyone.':'Organiser access only · Launch keeps award edits and preloaded nominees, and clears trial nominations and votes. <a href="/poty/demo">View sample nominations →</a> · '}<a href="/reunion/review">Organiser review</a></small>`:m.live?'':'<small>Organiser access only</small>'}
    <div class="py-arches">${groups.map((g,i)=>{
      const members=links[i], target=members.find(b=>b.phase==='voting') || members[0];
      const text=`${star}<b>${e(g)}</b><span>${target?count(members.length,'award'):'Coming up'}</span>`;
      return target?`<a href="${jump(view,target.id)}"${a?.group===g?' aria-current="true"':''}>${text}</a>`:`<div>${text}</div>`;
    }).join('')}</div>
  </div>
  ${!a&&m.notice?`<p class="py-note" role="status">${e(m.notice)}</p>`:''}
  ${live&&a!==live?`<a class="py-note" href="${jump(view,live.id)}">● ${demo?'Sample':'Live'} vote · ${e(live.title)} → ${countdown(live)}</a>`:''}
  ${managing?`<div class="py-tools">${editor(groups)}${drafts.length?hostForm(null,'openAll','','Open nominations for '+count(drafts.length,'draft'),'Open nominations for all eligible draft awards?'):''}</div>`:''}
  ${a?`<div class="py-layout">
    <div class="py-list"><h2>${e(a.group)}</h2>
      ${awards.filter(b=>a.group===b.group).map(b=>`<a href="${jump(view,b.id)}"${a===b?' aria-current="true"':''}>${e(b.title)}<small>${b.phase==='nominations'&&b.mine?'✓ Nominated':b.phase==='draft'&&b.prepared?.length?b.prepared.length+' preloaded':status(b)}</small></a>`).join('')}
    </div>
    <div id="poty" class="py-card" data-current="${a.id}">
      ${demo?'<a class="py-return" href="#preview">↑ Preview · Sample data</a>':''}
      ${m.notice?`<p class="py-note" role="status">${e(m.notice)}</p>`:''}
      <label class="py-switch">Choose an award<select data-award>${groups.map((g,i)=>links[i].length?`<optgroup label="${e(g)}">${options(links[i].map(b=>[jump(view,b.id),b.title+' · '+status(b)]),jump(view,a.id))}</optgroup>`:'').join('')}</select></label>
      <div class="py-kicker">${phases[a.phase]} · ${kinds[a.kind]}</div>
      <h2>${e(a.title)}</h2><p>${e(a.description)}</p>
      ${managing?manage(groups,a):play(m.people,a)}
    </div></div>`:
    `<div class="py-card py-empty"><h2>${managing?'Create your first award':'The stage is set'}</h2>
    ${managing?'':`<p>Keep this page open. Each vote lasts 60 seconds. The ballot will appear here when the host starts it.</p>${host?`<a class="cta cta-primary" href="${path('host')}">Host · Prepare awards →</a>`:''}`}</div>`}
  `;
}
  if(!model) return {caption,miniature};
  const m=model;
  const a=m.awards.find(b=>b.id===Number(m.focus)) || (m.view==='stage'?null:m.awards[0]);
  return m.view==='stage'?stage(a):desk(m,a);
}
export function potyBanner() {
  const {miniature}=renderPoty();
  return `<style>${potyBannerCSS}</style><a class="py-banner" href="/poty"><span>
    <span class="py-kicker">Sun, 27 Dec · 7:30 pm · Jaigarh Banquet</span>
    <strong>POTY Awards <i>(20 years later)</i></strong>
    <span>Nominate or vote ahead of the ceremony. Your vote carries into the 60-second live round for each award.</span></span>${miniature}<b>View awards →</b></a>`;
}

export function potyPage(m) {
  return `<style>${potyCSS}${m.view==='stage'?projectorCSS:''}</style><div class="py" data-stamp="${String(m.stamp).replace(/[^0-9-]/g,"")}">
    ${m.view==='stage'?projector(m):renderPoty(m)}
    <div class="py-update" role="status" hidden></div>
    </div><script src="/poty/client.js?v=ceremony" defer></script>`;
}

