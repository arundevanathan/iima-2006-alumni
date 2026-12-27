import {spotlightSamples} from './spotlight.mjs';
import {demoSummary} from './poty-demo.mjs';
export async function eventAccess(one,member) {
  try {
    const row=await one(`SELECT (SELECT host FROM reunion_event_access WHERE member=?) AS role,
      EXISTS(SELECT 1 FROM reunion_launch WHERE section='spotlight') AS spotlight,
      EXISTS(SELECT 1 FROM reunion_launch WHERE section='poty') AS poty`,member);
    return {host:row.role===1,spotlight:row.role!=null||!!row.spotlight,poty:row.role!=null||!!row.poty,
      spotlightLive:!!row.spotlight,potyLive:!!row.poty};
  } catch(error){
    if(/no such table:\s+(?:main\.)?(?:reunion_event_access|reunion_launch)\b/i.test(error.message))return {};
    throw error;
  }
}
const titles={spotlight:'Spotlight Us',poty:'POTY Awards'};
export function launchShare(section) {
  return {title:titles[section]+' · IIMA Class of 2006',url:'https://iima-class-of-2006.in/'+section,
    description:section==='poty'?'POTY is back! Add a nomination or vote now. Each award gets a final 60-second round at the ceremony. Your vote carries over and you can change it until the timer ends.':'What do you love doing outside work? Tell the batch in one line.'};
}

const root='/reunion/review';
const launch=root+'/launch';
const count=(n,word)=>n+' '+word+(n===1?'':'s');
const cta=(href,text)=>`<a class="review-primary" href="${href}">${text} <span aria-hidden="true">→</span></a>`;

function share(section){
  const {description,url}=launchShare(section);
  const message=titles[section]+' · IIMA ’06\n'+description+'\n'+url;
  return `<div class="review-share"><b>Batch link</b><a href="${url}">${url}</a>
    ${cta('https://wa.me/?text='+encodeURIComponent(message),'Share on WhatsApp')}</div>`;
}
function sampleBallot(){
  return `<a class="review-ballot" href="/poty/demo?step=vote" aria-label="See the sample ballot">
    <span>★ &nbsp; ${demoSummary.title} &nbsp; ★</span>
    <div>${demoSummary.names.map(name=>`<b>${name.replace(' ','<br>')}</b>`).join('')}</div>
    <small>${demoSummary.votes} sample votes cast</small></a>`;
}
function reviewCard(section,live){
  const awards=section==='poty';
  return `<section class="review-card" id="review-${section}">
    <div class="review-kicker"><span>${awards?'7:30 pm':'11:45 am'} · Jaigarh Banquet</span><span>${live?'Live for the batch':'Organisers only'}</span></div>
    <h2>${titles[section]}</h2>
    ${live?`<p>${awards?'Use host controls to start each 60-second round. Early votes count and can be changed until that round ends.':'Every signed-in classmate can now share a line in one of four categories.'}</p>
      ${cta('/'+section,'View '+titles[section])}${awards?'<a href="/poty/host">Host controls</a>':''}${share(section)}`:
    awards?`${sampleBallot()}
      ${cta('/poty/demo?step=host','See nominations received')}
      <nav aria-label="Preview POTY rounds">${[['draft','Draft controls'],['nominate','Nomination form'],['shortlist','Shortlist'],['vote','60-second ballot'],['sealed','Poll closed'],['reveal','Results'],['stage','Projector']].map(([step,text])=>`<a href="/poty/demo?step=${step}">${text}</a>`).join('')}</nav>
      <p>All preview rounds use fictional names and votes. Load the nominees for each 60-second vote in <a href="/poty/host">host controls</a>.</p>`:
    `<div class="review-faces">${spotlightSamples.map(s=>`<a href="${s.href}"><img src="${s.portrait}" alt="" width="245" height="370"><span>${s.name.split(' ')[0]}</span></a>`).join('')}</div>
       ${cta('/spotlight','View test spotlights')}
       <nav aria-label="Review Spotlight Us"><a href="/#spotlight-feature-heading">Home banner</a><a href="/spotlight#spotlight-share">Submission form</a></nav>
       <p>Four fictional stories, one per topic. Tap a picture to read the line as a classmate would see it.</p>`}
    ${live?'':`<div class="review-launch"><a href="${launch}?section=${section}">Reset test data &amp; go live</a>
      <small>Review what will change before confirming.</small></div>`}
  </section>`;
}
function reviewPage(access) {
  return `<style>${style}</style><div class="event-review">
    <div class="review-kicker">Machate Raho &nbsp; / &nbsp; Sunday, 27 December</div>
    <h1>Organiser review</h1>
    <p>Only the five organisers can see this page. Each section goes live separately.</p>
    <nav class="review-jump"><a href="#review-spotlight">Spotlight Us ↓</a><a href="#review-poty">POTY Awards ↓</a></nav><div class="review-grid">${reviewCard('spotlight',access.spotlightLive)}${reviewCard('poty',access.potyLive)}</div>
  </div>`;
}
function confirmPage(section,stats){
  const awards=section==='poty';
  return `<style>${style}</style><div class="event-review review-confirm">
    <a href="${root}">← Organiser review</a>
    <h1>Launch ${titles[section]}?</h1>
    <p>All signed-in batchmates will see this section on the home page, in the menu and on the agenda. The other section stays as it is.</p>
    <section class="review-card">
    ${awards?`<p>The sample screens will disappear. This permanently clears <b>${count(stats.n,'trial nomination')} and ${count(stats.v,'trial vote')}</b>, all shortlists, results and locked attendance figures.</p>
      <p>Your ${count(stats.awards,'active award')}, edits and archived awards are kept. Host-prepared nominees stay on their ballots. Each 60-second vote starts only when a host opens it.</p>`:
      `<p>The four examples will disappear. This permanently deletes <b>${count(stats.n,'trial submission')}</b>, including any lines the organisers added. The gallery starts empty.</p>`}
    <form method="post" action="${launch}">
      <input type="hidden" name="section" value="${section}">
      ${awards?`<label class="review-check"><input type="checkbox" name="open" value="yes" ${stats.polls?'':'disabled'}>Also open nominations immediately for ${count(stats.polls,'individual or pair award')}. Leave unchecked to use the hosts’ nominee lists.</label>`:''}
      <label class="review-check"><input type="checkbox" name="confirm" value="yes" required>I’m ready to clear the test data and launch ${titles[section]} for the batch.</label>
      <button class="review-primary" type="submit">Reset test data &amp; go live</button>
      <a href="${root}">Cancel</a>
    </form></section></div>`;
}

export async function reviewRoute({req,u,access,one,me,missing,redirect,show}){
  if(!access.host)return missing();
  if(u.pathname===root)return req.method==='GET'?show('Organiser review',reviewPage(access)):missing();
  const post=req.method==='POST';
  let data;
  try{data=post?await req.formData():u.searchParams;}catch{return missing();}
  const section=data.get('section');
  if(!Object.hasOwn(titles,section))return missing();
  const back=()=>redirect(root+'#review-'+section);
  if(access[section+'Live'])return back();
  if(!post){
    const stats=await one(section==='poty'?`SELECT (SELECT count(*) FROM poty_nominations) n,
      (SELECT count(*) FROM poty_votes) v, count(*) awards, count(*) FILTER (WHERE kind IN ('single','pair') AND prepared='[]') polls
      FROM poty_awards WHERE phase!='archived'`:'SELECT count(*) n FROM spotlight_submissions');
    return show('Launch '+titles[section],confirmPage(section,stats));
  }
  if(data.get('confirm')!=='yes')return new Response('Confirm the launch first.',{status:400});
  // Recheck the host role in the same statement that claims the launch and resets the trial.
  await one(`INSERT INTO reunion_launch(section,actor,launched_at,open_nominations)
    SELECT ?,member,?,? FROM reunion_event_access WHERE member=? AND host=1
    ON CONFLICT(section) DO NOTHING RETURNING section`,section,Date.now(),Number(section==='poty'&&data.get('open')==='yes'),me);
  return back();
}

const style=`
.event-review{width:min(1090px,94%);margin:clamp(1rem,4vw,3rem) auto 3rem;color:var(--ink)}
.event-review h1,.event-review h2{font:650 clamp(2.25rem,5vw,3.6rem)/1.08 var(--serif);letter-spacing:-.038em;margin:.4rem 0}
.event-review h2{font-size:clamp(1.9rem,3vw,2.45rem);margin:0}
.event-review p{line-height:1.4;margin:0;color:var(--muted)}
.event-review a{color:var(--brick);font-weight:650;text-underline-offset:.19em}
.review-kicker{font:500 .76rem/1.45 var(--mono);letter-spacing:.055em;text-transform:uppercase;color:var(--brick);display:flex;flex-wrap:wrap;justify-content:space-between;gap:.2rem .8rem}
.review-kicker span:first-child{color:var(--muted)}
.review-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1.25rem;margin-top:1.6rem}
.review-card{background:var(--paper);border:1px solid var(--line);padding:clamp(1rem,2.6vw,1.9rem);border-radius:1.15rem;display:flex;flex-direction:column;gap:1rem;scroll-margin-top:6rem}
.review-card nav{display:flex;flex-wrap:wrap;gap:.6rem 1rem}
.review-faces,.review-ballot{height:clamp(10rem,18vw,14rem);display:flex;gap:3%;justify-content:center}
.review-faces a{display:flex;flex-direction:column;align-items:center;text-decoration:none;justify-content:end;min-width:0;gap:.42rem;flex:1}
.review-faces img{width:100%;height:calc(100% - 2.2rem);object-fit:cover;border-radius:6rem 6rem 0 0;border:3px solid #c4573a;border-bottom:0;padding:3px}
.review-faces a:nth-child(2) img{border-color:#c98a3e}.review-faces a:nth-child(3) img{border-color:#7a8f6b}.review-faces a:nth-child(4) img{border-color:#6f9eb7}
.event-review .review-ballot{background:#0e2f45;border:1px solid #6f9eb7;border-radius:1rem;flex-direction:column;text-decoration:none;color:#e4c08a;text-align:center;padding:.75rem}
.review-ballot span{font:600 1.4rem/1.2 var(--serif)}
.review-ballot div{display:flex;justify-content:center;gap:4%;height:60%;align-items:end}
.review-ballot b{width:26%;max-width:120px;display:grid;align-content:center;height:95%;background:#faf5e9;color:#0e2f45;border-radius:7rem 7rem 0 0;line-height:1.1;padding-top:.7rem;outline:3px solid #c4573a;outline-offset:2px}
.review-ballot b:nth-child(2){outline-color:#c98a3e}.review-ballot b:last-child{outline-color:#7a8f6b}
.event-review small{display:block;color:var(--muted);font:400 .93rem/1.4 var(--sans)}.review-ballot small{color:#faf5e9;margin-top:.3rem}
.event-review .review-primary{display:flex;gap:.5rem;align-items:center;justify-content:center;text-align:center;background:var(--brick);color:var(--on-brick);border:0;border-radius:.65rem;text-decoration:none;font:650 1.05rem/1.3 var(--sans);padding:.8rem 1rem;cursor:pointer}
.review-primary:hover{filter:brightness(1.09)}
.review-launch,.review-share{margin-top:auto;border-top:1px solid var(--line);padding-top:1rem;display:grid;gap:.35rem;overflow-wrap:anywhere}
.review-share .review-primary{margin-top:.6rem}.review-launch a{color:var(--ink)}
.review-confirm{max-width:620px}.review-confirm h1,.review-confirm .review-card{margin-top:1.25rem}
.review-confirm form{display:grid;gap:1rem}
.event-review .review-check{text-transform:none;letter-spacing:normal;font-weight:500;display:flex;gap:.75rem;align-items:start;color:var(--ink);font-size:1rem;line-height:1.4}
.event-review .review-check input{flex:0 0 1.2rem;width:1.2rem;height:1.2rem;margin:.1rem 0;accent-color:var(--brick)}
.review-jump{display:none}@media(max-width:760px){.review-jump{display:flex;gap:1.5rem;margin-top:1rem}.review-grid{grid-template-columns:1fr}.review-card{gap:.8rem}.review-ballot b{font-size:.91rem}.review-faces{height:clamp(10rem,44vw,14rem)}}
`;

