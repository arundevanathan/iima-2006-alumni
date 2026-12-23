const topics = [
  {id:'fitness',title:'Fit is the new cool',caption:'Ageing in reverse',example:'I organise a Sunday running group and ran my first half marathon last year.'},
  {id:'arts',title:'Celebrating the arts',caption:'Charting their own path',example:'I paint in watercolours and started showing my work at local exhibitions.'},
  {id:'impact',title:'Making a difference',caption:'Giving back in many ways',example:'I mentor first-generation college students through a local nonprofit.'},
  {id:'passion',title:'Passionate about…',caption:'Passion projects match career zest',example:'I photograph old neighbourhoods and document the stories of the people who live there.'}
];
const topicById = new Map(topics.map(topic=>[topic.id,topic]));
export const topicName = topic=>topicById.get(topic)?.title;
const limit = 240;
const base = '/spotlight';
const reviewPath = '/reunion/review';
const organizerPath = base+'/admin';
const csvPath = organizerPath+'/submissions.csv';
export const spotlightSampleLabel = 'Test spotlight · Organisers only';
export const spotlightSamples = [
  {topic:'fitness',name:'Ira Vardekar',line:'My daughter taught me to swim at 45. Now we race each other to the end of the pool every Saturday.'},
  {topic:'arts',name:'Neel Karmali',line:'I play the tabla at our neighbourhood open mic, where the chai seller keeps better time than I do.'},
  {topic:'impact',name:'Mira Velankar',line:'I run a Sunday bicycle repair workshop with teens who now fix punctures faster than I can.'},
  {topic:'passion',name:'Kabir Menavali',line:'I collect handwritten recipes from my aunts, including the ones that measure everything in fistfuls.'}
].map(sample=>({...sample,href:base+'/sample/'+sample.topic,portrait:'/assets/spotlight-'+sample.topic+'.webp'}));
const escape = value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const hidden = (name,value)=>`<input type="hidden" name="${name}" value="${escape(value)}">`;
const formLink = topic=>`${base}?topic=${topic}#spotlight-share`;
const when = new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'});
const feedback = {
  deleted:'Your line was removed.',
  stale:'This line changed after you opened the form. Review the current version and try again.',
  invalid:'Write a short line of up to 240 characters.'
};

function topicCard(topic){
  return `<a class="spotlight-topic spotlight-${topic.id}" href="${formLink(topic.id)}">
    <span class="spotlight-arch"><img src="/assets/spotlight-${topic.id}.webp" width="245" height="370" decoding="async" alt=""></span>
    <span class="spotlight-topic-name">${topic.title}</span>
    <span class="spotlight-topic-caption">${topic.caption}</span>
  </a>`;
}

function portrait(name,url){
  if(url)return `<img class="spotlight-face" src="${escape(url)}" width="72" height="72" loading="lazy" decoding="async" alt="">`;
  const initials=String(name??'').trim().split(/\s+/u).slice(0,2).map(part=>[...part][0]).join('');
  return `<span class="spotlight-face spotlight-initials" aria-hidden="true">${escape(initials)}</span>`;
}

function spotlightForm(member, photo, entries, topic, result, publishedTopic, live){
  const own=entries.find(row=>row.topic===topic?.id);
  const available=topics.filter(option=>!entries.some(row=>row.topic===option.id));
  const status=result==='saved'
    ? (live?'Your line is visible to batchmates.':'Your line is visible to the five organisers.')
    : (Object.hasOwn(feedback,result)?feedback[result]:'');
  const previewLink=result==='saved'&&entries.some(row=>row.topic===publishedTopic)
    ? ` <a href="${base}/${member.id}#line-${publishedTopic}">View your spotlight</a>` : '';
  return `<section class="spotlight-share" id="spotlight-share" aria-labelledby="spotlight-share-title">
    <div>
      <h2 id="spotlight-share-title">${own?'Edit your line':'Share a line'}</h2>
      <div class="spotlight-byline">${portrait(member.name,photo)}<p>Posting as <strong>${escape(member.name)}</strong></p></div>
      <p>Share one line per topic. You can edit or remove it anytime.</p>
      <p class="spotlight-privacy">${live?'Your name, photo and line will be visible to batchmates.':
        'Your name, photo and line will be visible only to the five organisers during this trial. Trial lines will be cleared at launch.'}</p>
    </div>
    <div>
      ${status?`<p class="spotlight-status" role="status">${status}${previewLink}</p>`:''}
      ${own||available.length?`<form action="${base}/submission" method="post" class="spotlight-form">
        ${hidden('audience',live?'batch':'review')}
        ${hidden('revision',own?.revision)}
        ${own?`${hidden('topic',topic.id)}<p class="spotlight-selected">${topic.title}</p>`:
          `<label for="spotlight-topic">Topic</label>
          <select id="spotlight-topic" name="topic" required>
            <option value="">Choose a topic</option>
            ${available.map(option=>`<option value="${option.id}"${topic?.id===option.id?' selected':''}>${option.title}</option>`).join('')}
          </select>`}
        <label for="spotlight-line">Your line</label>
        <textarea id="spotlight-line" name="line" rows="3" maxlength="${limit}" aria-describedby="spotlight-length" placeholder="${escape(topic?.example??'What do you spend time on outside work?')}" required>${escape(own?.line)}</textarea>
        <p class="spotlight-length" id="spotlight-length">Up to ${limit} characters.</p>
        <div class="spotlight-actions"><button name="action" value="save">${own?'Save changes':'Publish my line'}</button>
          ${own?`<a href="${base}#spotlight-share">Cancel edit</a>`:''}
        </div>
      </form>`:'<p>You’ve shared a line in all four topics. Choose one below to make changes.</p>'}
    </div>
  </section>`;
}

function ownSubmissions(member,entries,live){
  if(!entries.length)return '';
  return `<section class="spotlight-own" aria-labelledby="spotlight-own-title">
    <h2 id="spotlight-own-title">Your lines</h2>
    <ul>${topics.flatMap(topic=>entries.filter(row=>row.topic===topic.id).map(row=>`<li>
      <div><h3>${topic.title}</h3><p>${escape(row.line)}</p></div>
      <div class="spotlight-actions"><a href="${base}/${member.id}#line-${topic.id}" aria-label="View your spotlight for ${topic.title}">View</a>
      <a href="${formLink(topic.id)}" aria-label="Edit your line for ${topic.title}">Edit</a>
        <details><summary aria-label="Withdraw your line for ${topic.title}">Withdraw</summary>
          <form method="post" action="${base}/submission">
            ${hidden('audience',live?'batch':'review')}
            ${hidden('topic',topic.id)}${hidden('revision',row.revision)}
            <button name="action" value="delete">Confirm withdrawal</button>
          </form>
        </details>
      </div>
    </li>`)).join('')}</ul>
  </section>`;
}

function spotlightGallery(rows,preview){
  return `<section class="spotlight-gallery" aria-labelledby="spotlight-gallery-title">
    <h2 id="spotlight-gallery-title">In the spotlight</h2>
    <ul>${rows.map(row=>{
      const topic=topicById.get(row.topic);
      const href=row.href||`${base}/${row.member}#line-${topic.id}`;
      return `<li><a class="spotlight-entry spotlight-${topic.id}" href="${href}">
        ${portrait(row.name,row.portrait)}
        <div>${preview?`<p class="spotlight-test-label">${spotlightSampleLabel}</p>`:''}<p class="spotlight-entry-topic">${topic.title}</p><h3>${escape(row.line)}</h3><p class="spotlight-entry-name">${escape(row.name)}</p></div>
      </a></li>`;
    }).join('')}</ul>
  </section>`;
}

function classmatePage(rows,member,host,live){
  const classmate=rows[0];
  return `<style>${spotlightCSS}</style><div class="spotlight-page spotlight-person">
    <header>
      <nav class="spotlight-actions" aria-label="Spotlight navigation">
        <a href="${base}">← Back to Spotlight Us</a>${host?`<a href="${reviewPath}">Back to organiser review</a>`:''}
      </nav>
      <div class="spotlight-person-name">${portrait(classmate.name,classmate.portrait)}<h1>${escape(classmate.name)}</h1></div>
      ${host&&!live?`<p class="spotlight-test-label">${spotlightSampleLabel}</p>`:''}
      <a class="cta spotlight-button" href="/people/${classmate.member}">View profile <span aria-hidden="true">→</span></a>
    </header>
    ${rows.map(row=>{
      const topic=topicById.get(row.topic);
      return `<section id="line-${topic.id}" class="spotlight-story spotlight-${topic.id}">
        <h2 class="spotlight-entry-topic">${topic.title}</h2>
        <p>${escape(row.line)}</p>
        ${member.id===row.member?`<a href="${formLink(topic.id)}">Edit your line</a>`:''}
      </section>`;
    }).join('')}
  </div>`;
}

function samplePage(sample){
  const topic=topicById.get(sample.topic);
  return `<style>${spotlightCSS}</style><div class="spotlight-page spotlight-person">
    <header>
      <nav class="spotlight-actions" aria-label="Spotlight navigation">
        <a href="${base}">← Back to Spotlight Us</a><a href="${reviewPath}">Back to organiser review</a>
      </nav>
      <div class="spotlight-person-name">
        ${portrait(sample.name,sample.portrait)}
        <div><p class="spotlight-test-label">${spotlightSampleLabel}</p><h1>${escape(sample.name)}</h1></div>
      </div>
    </header>
    <section class="spotlight-story spotlight-${topic.id}">
      <h2 class="spotlight-entry-topic">${topic.title}</h2>
      <p>${escape(sample.line)}</p>
    </section>
  </div>`;
}

function spotlightPage({member,photo,entries=[],published=[],topic,result,publishedTopic,unavailable=false,host=false,live=false}){
  const preview=host&&!live;
  const stories=preview?[...published,...spotlightSamples]:published;
  return `<style>${spotlightCSS}</style><div class="spotlight-page">
    <header class="spotlight-hero">
      ${host?`<p><a href="${reviewPath}">← Back to organiser review</a></p>`:''}
      <p class="spotlight-event"><span>Sun, 27 Dec</span><span>11:45 AM–12:45 PM</span><span>Jaigarh Banquet</span></p>
      <h1>Spotlight Us</h1>
      <p class="spotlight-subtitle">Twenty years of stories. Here’s to the people behind them.</p>
      <p class="spotlight-intro">What do you love doing outside work? Tell us in a line so we can celebrate it at the reunion.</p>
      <a class="cta spotlight-button" href="#spotlight-share">Share your line <span aria-hidden="true">↓</span></a>
    </header>
    ${stories.length?spotlightGallery(stories,preview):''}
    <nav class="spotlight-topics" aria-label="Spotlight topics">
      ${topics.map(topicCard).join('')}
    </nav>
    ${unavailable?`<section class="spotlight-share" id="spotlight-share"><div><h2>Share a line</h2><p role="status">Spotlight submissions are temporarily unavailable. Please check back soon.</p></div></section>`:
      spotlightForm(member,photo,entries,topic,result,publishedTopic,live)+ownSubmissions(member,entries,live)}
    ${host&&member.role==='admin'?`<p class="spotlight-organizer-link"><a href="${organizerPath}">Review submissions</a></p>`:''}
  </div>`;
}

function adminPage(rows){
  const classmates=new Set(rows.map(row=>row.member)).size;
  return `<style>${spotlightCSS}</style><div class="spotlight-page spotlight-admin">
    <header>
      <a href="${base}">← Back to Spotlight Us</a>
      <h1>Spotlight Us submissions</h1>
      <div class="spotlight-actions"><p>${rows.length} ${rows.length===1?'line':'lines'} from ${classmates} ${classmates===1?'classmate':'classmates'}</p>
      <a class="cta spotlight-button" href="${csvPath}">Download CSV</a></div>
    </header>
    <nav aria-label="Jump to topic" class="spotlight-jumps">
      ${topics.map(topic=>`<a href="#review-${topic.id}">${topic.title}</a>`).join('')}
    </nav>
    ${topics.map(topic=>{
      const entries=rows.filter(row=>row.topic===topic.id);
      return `<section class="spotlight-review spotlight-${topic.id}" id="review-${topic.id}" aria-labelledby="review-title-${topic.id}">
        <h2 id="review-title-${topic.id}">${topic.title} <small>${entries.length}</small></h2>
        ${entries.length?`<ul>${entries.map(row=>`<li><div><strong>${escape(row.name)}</strong>
        <time datetime="${new Date(row.updated).toISOString()}">${escape(when.format(row.updated))} IST</time></div><p>${escape(row.line)}</p></li>`).join('')}</ul>`:
        '<p>No submissions yet.</p>'}
      </section>`;
    }).join('')}
  </div>`;
}

function submissionCSV(rows){
  const cell=value=>{
    const text=String(value);
    const safe=/^\s*[=+\-@＝＋－＠]|^[\t\r\n]/u.test(text)?"'"+text:text;
    return '"'+safe.replaceAll('"','""')+'"';
  };
  const data=[['Topic','Classmate','Line','Last updated (UTC)'],
    ...topics.flatMap(topic=>rows.filter(row=>row.topic===topic.id)
      .map(row=>[topic.title,row.name,row.line,new Date(row.updated).toISOString()]))];
  return '\uFEFF'+data.map(row=>row.map(cell).join(',')).join('\r\n')+'\r\n';
}

export async function spotlightRoute({req,u,member,one,all,show,redirect,missing,spotlightPeople,spotlightPortrait,host=false,live=false}){
  if(!member?.id)return missing();
  const path=u.pathname, me=member.id;
  const readOwn=()=>all('SELECT topic,line,revision FROM spotlight_submissions WHERE member=?',me);
  const review=()=>all(`SELECT s.member,s.topic,s.line,s.updated,r.name
    FROM spotlight_submissions s JOIN roster r ON r.id=s.member
    ORDER BY r.name COLLATE NOCASE,s.member`);
  const supportedRows=rows=>rows.filter(row=>topicById.has(row.topic));
  try{
    if(req.method==='GET'&&path===base){
      const [entries,published,photo]=await Promise.all([readOwn(),spotlightPeople(),spotlightPortrait()]);
      return await show('Spotlight Us',spotlightPage({member,photo,entries:supportedRows(entries),published:supportedRows(published),host,live,
        topic:topicById.get(u.searchParams.get('topic')),result:u.searchParams.get('result'),
        publishedTopic:u.searchParams.get('published')}));
    }
    if(req.method==='GET'&&path.startsWith(base+'/sample/')){
      const sample=host&&!live&&spotlightSamples.find(entry=>entry.href===path);
      return sample?await show(sample.name+' | Spotlight Us',samplePage(sample)):missing();
    }
    const profile=/^\/spotlight\/([1-9][0-9]*)$/.exec(path);
    if(req.method==='GET'&&profile){
      const id=Number(profile[1]);
      if(!Number.isSafeInteger(id))return missing();
      const rows=supportedRows(await spotlightPeople(id));
      return rows.length?await show(rows[0].name+' | Spotlight Us',classmatePage(rows,member,host,live)):missing();
    }
    if(req.method==='GET'&&(path===organizerPath||path===csvPath)){
      if(!host||member.role!=='admin')return missing();
      const rows=supportedRows(await review());
      if(path===organizerPath)return await show('Spotlight Us submissions',adminPage(rows));
      return new Response(submissionCSV(rows),{headers:{
        'Content-Type':'text/csv; charset=utf-8',
        'Content-Disposition':'attachment; filename="spotlight-us-submissions.csv"',
        'Cache-Control':'private, no-store'
      }});
    }
    if(req.method!=='POST'||path!==base+'/submission')return missing();
    const invalidForm=()=>new Response('Choose a Spotlight Us topic and try again.',{status:400});
    let data;
    try{data=await req.formData();}catch{return invalidForm();}
    const topic=data.get('topic'), revision=data.get('revision'), action=data.get('action');
    const audience=data.get('audience');
    if(live?audience!=='batch':audience!==null&&audience!=='review')
      return new Response('The Spotlight Us audience has changed. Open Spotlight Us to get the current form.',{status:409});
    if(!topicById.has(topic)||typeof revision!=='string'||(revision&&!/^[a-f0-9-]{36}$/.test(revision)))return invalidForm();
    const back=(result,select=topic)=>redirect(`${base}?result=${result}${select?'&topic='+select:''}#spotlight-share`);
    if(action==='delete'&&revision){
      const removed=await one('DELETE FROM spotlight_submissions WHERE member=? AND topic=? AND revision=? RETURNING member',me,topic,revision);
      return removed?back('deleted',''):back('stale');
    }
    if(action!=='save')return invalidForm();
    const raw=data.get('line');
    const line=typeof raw==='string'?raw.trim().replace(/\s+/gu,' '):'';
    if(!line||line.length>limit||/[\u0000-\u001f\u007f]/u.test(line))return back('invalid');
    const updated=Date.now(), next=crypto.randomUUID();
    const saved=revision
      ? await one(`UPDATE spotlight_submissions SET line=?,updated=?,revision=?
        WHERE member=? AND topic=? AND revision=? RETURNING member`,line,updated,next,me,topic,revision)
      : await one(`INSERT INTO spotlight_submissions(member,topic,line,updated,revision)
        SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM reunion_launch WHERE section='spotlight')=?
        ON CONFLICT(member,topic) DO NOTHING RETURNING member`,me,topic,line,updated,next,+live);
    return saved?redirect(`${base}?result=saved&published=${topic}#spotlight-share`):back('stale');
  }catch(error){
    if(!/no such table:\s+(?:main\.)?spotlight_submissions\b/i.test(error?.message??''))throw error;
    if(req.method==='GET'&&path===base)return show('Spotlight Us',spotlightPage({member,unavailable:true,host,live}));
    return new Response('Spotlight submissions are temporarily unavailable. Please check back soon.',{status:503});
  }
}

const spotlightCSS = `
.spotlight-page{--sp-paper:#faf5e9;--sp-ink:#0e2f45;--sp-muted:#585748;--sp-line:#d9c6a6;
  --sp-brick:#8b3f2f;--sp-form:#f2e7d3;--sp-fitness:#a5442d;--sp-arts:#815416;--sp-impact:#4f5e3a;--sp-passion:#0e2f45;
  max-width:70rem;margin:.25rem auto 1.25rem;padding:clamp(1rem,4vw,3.5rem);border:1px solid var(--sp-line);
  color:var(--sp-ink);background:var(--sp-paper)}
[data-theme=dark] .spotlight-page{--sp-paper:var(--paper);--sp-ink:var(--ink);--sp-muted:var(--muted);--sp-line:var(--concrete);
  --sp-brick:var(--brick);--sp-form:var(--tint);--sp-fitness:#f09e80;--sp-arts:#e4c08a;--sp-impact:#bbc6a1;--sp-passion:#a6c7d9}
.member-site main:has(>.spotlight-page){background:transparent;border:0;margin-block:clamp(.4rem,2vw,1.5rem)}
.spotlight-page a{color:var(--sp-brick)}
.spotlight-hero{max-width:54rem;margin-bottom:clamp(1.6rem,4vw,2.6rem)}
.spotlight-event{display:flex;flex-wrap:wrap;align-items:center;gap:.25rem .65rem;margin:0 0 .55rem;
  color:var(--sp-brick);font:650 clamp(.73rem,2vw,.92rem)/1.5 var(--sans);text-transform:uppercase;letter-spacing:.105em}
.spotlight-event span{white-space:nowrap}
.spotlight-event span+span{padding-inline-start:.65rem;border-inline-start:1px solid var(--sp-brick)}
.spotlight-page h1{margin:.2rem 0 .45rem;color:var(--sp-brick);font:650 clamp(2.7rem,7vw,4.7rem)/1.03 var(--serif);letter-spacing:-.035em}
.spotlight-subtitle{margin:.65rem 0;color:var(--sp-muted);font:italic 500 clamp(1.17rem,3vw,1.75rem)/1.35 var(--serif)}
.spotlight-intro{max-width:40rem;margin:.65rem 0 .85rem}
.spotlight-page .spotlight-button,.spotlight-page button{border-radius:3px;background:var(--sp-brick);color:var(--sp-paper);font-weight:700}
.spotlight-page .spotlight-button{gap:.65rem}
.spotlight-page .spotlight-button:hover,.spotlight-page button:hover{background:var(--sp-ink);color:var(--sp-paper)}
.spotlight-page :is(a,button,select,textarea,summary):focus-visible{outline:2px solid var(--sp-ink);outline-offset:3px}
.spotlight-topics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-items:start;gap:clamp(1rem,3vw,2rem) clamp(.7rem,2.6vw,1.8rem)}
.spotlight-fitness{--topic-ink:var(--sp-fitness);--topic-rule:#c4573a}
.spotlight-arts{--topic-ink:var(--sp-arts);--topic-rule:#c98a3e}
.spotlight-impact{--topic-ink:var(--sp-impact);--topic-rule:#7a8f6b}
.spotlight-passion{--topic-ink:var(--sp-passion);--topic-rule:#49778f}
.spotlight-page .spotlight-topic{display:flex;flex-direction:column;gap:.25rem;align-items:center;text-align:center;
  min-width:0;padding:0;border-radius:50% 50% 4px 4px / 24% 24% 4px 4px;color:var(--topic-ink);text-decoration:none}
.spotlight-page .spotlight-topic:hover{background:transparent}
.spotlight-arch{display:block;width:100%;padding:clamp(.21rem,.5vw,.4rem) clamp(.21rem,.5vw,.4rem) 0;
  border:clamp(.19rem,.45vw,.35rem) solid var(--topic-rule);border-bottom:0;border-radius:50% 50% 0 0 / 33% 33% 0 0;overflow:hidden}
.spotlight-arch img{display:block;width:100%;height:auto;aspect-ratio:245/370;object-fit:cover;border-radius:50% 50% 0 0 / 33% 33% 0 0}
.spotlight-topic-name{margin-top:.37rem;font:650 clamp(.95rem,2.3vw,1.42rem)/1.17 var(--serif)}
.spotlight-topic:hover .spotlight-topic-name,.spotlight-topic:focus-visible .spotlight-topic-name{text-decoration:underline;text-underline-offset:.18em}
.spotlight-topic-caption{color:var(--sp-muted);font:italic 500 clamp(.84rem,1.7vw,1.07rem)/1.2 var(--serif)}
.spotlight-gallery{margin:0 0 clamp(1.75rem,4vw,2.8rem)}
.spotlight-gallery ul{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,21rem),1fr));gap:.75rem;
  list-style:none;margin:0;padding:0}
.spotlight-gallery li{min-width:0}
.spotlight-page .spotlight-entry{display:grid;grid-template-columns:auto minmax(0,1fr);align-items:start;gap:.75rem;
  height:100%;padding:.85rem;border:1px solid var(--sp-line);border-top:3px solid var(--topic-rule);
  color:var(--sp-ink);text-decoration:none;background:var(--sp-form)}
.spotlight-entry:hover h3{text-decoration:underline;text-underline-offset:.18em}
.spotlight-entry h3{margin:.22rem 0;font:600 clamp(1.07rem,2.2vw,1.27rem)/1.23 var(--serif);overflow-wrap:anywhere}
.spotlight-entry-name,.spotlight-entry-topic{margin:0;color:var(--sp-muted);font-size:.88rem;overflow-wrap:anywhere}
.spotlight-entry-topic{color:var(--topic-ink,var(--sp-ink));font-weight:700}
.spotlight-test-label{margin:0 0 .3rem;color:var(--sp-brick);font:700 .75rem/1.3 var(--sans)}
.spotlight-face{display:block;flex:none;width:3.75rem;height:3.75rem;aspect-ratio:1;object-fit:cover;
  object-position:center 32%;border-radius:50%;border:1px solid var(--sp-line);background:var(--sp-paper)}
.spotlight-initials{display:grid;place-items:center;color:var(--sp-brick);font:650 1.1rem var(--serif)}
.spotlight-byline,.spotlight-person-name{display:flex;align-items:center;gap:.65rem;margin:1rem 0}
.spotlight-byline .spotlight-face{width:2.55rem;height:2.55rem}
.spotlight-person-name .spotlight-face{width:clamp(5rem,13vw,9rem);height:auto}
.spotlight-person-name .spotlight-initials{font-size:1.8rem}
.spotlight-person h1{font-size:clamp(2rem,5.6vw,3.5rem);overflow-wrap:anywhere}
.spotlight-story{scroll-margin-top:90px;margin:1rem 0;padding:clamp(.9rem,3vw,1.5rem);
  border:1px solid var(--sp-line);border-top:3px solid var(--topic-rule);background:var(--sp-form);
  scroll-margin-top:calc(var(--mast-height,60px) + 1rem)}
.spotlight-story h2{font:700 1rem/1.3 var(--sans);color:var(--topic-ink,var(--sp-ink));margin:0}
.spotlight-story p{margin:.3rem 0;font:600 clamp(1.4rem,3vw,2.2rem)/1.3 var(--serif);overflow-wrap:anywhere}
.spotlight-page :is(.spotlight-share,.spotlight-review){scroll-margin-top:calc(var(--mast-height,60px) + 1rem)}
.spotlight-share{display:grid;gap:1rem;margin-top:clamp(1.5rem,4vw,3.5rem);padding:clamp(.9rem,3vw,2rem);
  border:1px solid var(--sp-line);border-top:3px solid var(--sp-brick);background:var(--sp-form)}
.spotlight-page h2{margin:0 0 .7rem;font:650 clamp(1.55rem,4vw,2.1rem)/1.16 var(--serif)}
.spotlight-share p{margin:.4rem 0}
.spotlight-page :is(.spotlight-privacy,.spotlight-length){color:var(--sp-muted);font-size:.95rem}
.spotlight-form label{color:var(--sp-ink);text-transform:none;letter-spacing:normal;font-size:1rem;font-weight:700;margin:0 0 .25rem}
.spotlight-form select{margin-bottom:.8rem}
.spotlight-form :is(textarea,select){min-height:44px;border:1px solid var(--sp-line);border-radius:3px;
  background:var(--sp-paper);color:var(--sp-ink)}
.spotlight-form textarea{resize:vertical}
.spotlight-form textarea::placeholder{color:var(--sp-muted);opacity:1}
.spotlight-page .spotlight-selected{margin:0 0 .55rem;color:var(--sp-brick);font:650 1.25rem/1.25 var(--serif)}
.spotlight-page .spotlight-status{margin:0 0 .9rem;padding:.55rem .7rem;background:var(--sp-paper);
  border-inline-start:3px solid var(--sp-brick)}
.spotlight-actions{display:flex;flex-wrap:wrap;align-items:center;gap:.25rem .85rem;margin-top:.45rem}
.spotlight-actions button{min-height:44px}
.spotlight-actions summary{color:var(--sp-brick);cursor:pointer}
.spotlight-own,.spotlight-organizer-link{margin-top:clamp(1.5rem,3vw,2.5rem)}
.spotlight-page :is(.spotlight-own,.spotlight-review) ul{list-style:none;margin:0;padding:0}
.spotlight-page :is(.spotlight-own,.spotlight-review) li{display:flex;flex-wrap:wrap;justify-content:space-between;
  gap:.6rem 1.2rem;border-top:1px solid var(--sp-line);padding:.85rem 0}
.spotlight-own li>div:first-child{flex:2 1 18rem;min-width:0}
.spotlight-page :is(.spotlight-own,.spotlight-review) li p{margin:0;overflow-wrap:anywhere}
.spotlight-own h3{margin:0 0 .15rem;font-size:1.15rem}
.spotlight-own .spotlight-actions{align-items:baseline;margin:0}
.spotlight-admin header p{margin:0}
.spotlight-admin .spotlight-jumps{display:flex;gap:.4rem .9rem;flex-wrap:wrap;margin:1.5rem 0}
.spotlight-review{border-top:3px solid var(--topic-rule);padding:.7rem 0;margin-top:1rem}
.spotlight-review h2{color:var(--topic-ink,var(--sp-ink))}
.spotlight-review :is(time,small){color:var(--sp-muted);font:500 .86rem/1.3 var(--sans)}
.spotlight-review time{display:block;margin-top:.2rem}
.spotlight-review li>p{flex:2 1 17rem;min-width:0}
.spotlight-review li>div{flex:1 1 11rem}
@media(min-width:40rem){
  .spotlight-topics{grid-template-columns:repeat(4,minmax(0,1fr))}
  .spotlight-share{grid-template-columns:minmax(0,1.05fr) minmax(0,1.5fr);gap:2rem}
}
`;
