import {spotlightSampleLabel,spotlightSamples} from './spotlight.mjs';

export function spotlightBanner(rows,topicName,e,preview=false,live=false) {
  const topics=['fitness','arts','impact','passion'];
  const featuredTopics=new Set(rows.map(row=>row.topic));
  const stories=preview?[...rows,...spotlightSamples.filter(sample=>!featuredTopics.has(sample.topic))].slice(0,4):rows;
  const cards=(stories.length?stories:topics.map(topic=>({topic}))).map(({member,topic,name,line,portrait,href:sampleHref})=>{
    const href=sampleHref||(member?'/spotlight/'+member+'#line-'+topic:'/spotlight?topic='+topic+'#spotlight-share');
    const src=member?portrait:'/assets/spotlight-'+topic+'.webp';
    const initials=name?.trim().split(/\s+/).slice(0,2).map(part=>[...part][0]).join('');
    return `<a class="feature-person" href="${href}" data-topic="${topic}">
      <span class="feature-frame">${src?`<img src="${e(src)}" alt="" loading="lazy" decoding="async">`:`<span aria-hidden="true">${e(initials)}</span>`}</span>
      ${name?`<strong>${e(name)}</strong>`:''}
      ${preview?`<span class="feature-test-label">${spotlightSampleLabel}</span>`:''}
      <span class="feature-category">${e(topicName(topic))}</span>
      ${line?`<span class="feature-line">${e(line)}</span>`:''}
    </a>`;
  }).join('');
  return `<section class="spotlight-feature" aria-labelledby="spotlight-feature-heading">
    <div class="feature-intro">
      <p>${live?'Sun · 11:45 am':'Organiser access · Sun · 11:45 am'}</p>
      <h2 id="spotlight-feature-heading"><a href="/spotlight">Spotlight Us</a></h2>
      <p>What keeps you busy outside work? Tell us in a line.</p>
      <div><a class="cta cta-primary" href="/spotlight#spotlight-share">Add your spotlight</a>
      ${stories.length?'<a class="feature-all" href="/spotlight">See all stories →</a>':''}</div>
    </div>
    <div class="feature-faces" style="--count:${Math.min(stories.length||4,4)}">${cards}</div>
  </section>`;
}

export const spotlightBannerCSS = `
.spotlight-feature{padding:clamp(1.4rem,3.5vw,3.5rem) max(5vw,calc((100vw - 1320px)/2));display:grid;grid-template-columns:minmax(15rem,1fr) minmax(0,2.35fr);align-items:center;gap:3vw;background:var(--paper);color:var(--ink);border-block:1px solid var(--line)}
.feature-intro p{margin:0 0 1.1rem;max-width:30ch;line-height:1.4}
.feature-intro p:first-child{font:650 .73rem/1.5 var(--sans);text-transform:uppercase;letter-spacing:.11em;color:var(--brick);margin-bottom:.55rem;max-width:none}
.feature-intro h2{font:650 clamp(2rem,3.6vw,3.6rem)/1.1 var(--serif);letter-spacing:-.035em;margin:0 0 .5rem}
.feature-intro h2 a,.feature-faces a{color:inherit;text-decoration:none}
.feature-intro>div{display:flex;align-items:center;gap:.8rem 1.2rem;flex-wrap:wrap}
.feature-intro .feature-all{font-weight:600;color:var(--brick);text-underline-offset:.24em}
.feature-faces{display:grid;grid-template-columns:repeat(var(--count),minmax(0,1fr));gap:clamp(.9rem,1.6vw,1.6rem);align-items:start}
.feature-person{--stroke:#c4573a;min-width:0;display:flex;align-items:center;flex-direction:column;text-align:center;overflow-wrap:anywhere}
.feature-person[data-topic=arts]{--stroke:#c98a3e}
.feature-person[data-topic=impact]{--stroke:#7a8f6b}
.feature-person[data-topic=passion]{--stroke:var(--navy)}
:root[data-theme=dark] .feature-person[data-topic=passion]{--stroke:#6f9eb7}
.feature-frame{display:block;width:min(100%,175px);aspect-ratio:5/6;padding:4px 4px 0;border:4px solid var(--stroke);border-bottom:0;border-radius:50% 50% 0 0 / 42% 42% 0 0;margin-bottom:.7rem}
.feature-frame>*{display:grid;place-items:center;background:var(--tint);font:600 2.3rem var(--serif);width:100%;height:100%;object-fit:cover;object-position:50% 36%;border-radius:inherit}
.feature-person strong{font:650 clamp(1.04rem,1.5vw,1.42rem)/1.13 var(--serif)}
.feature-category{display:block;margin:.3rem 0;font:650 .85rem/1.18 var(--sans);color:var(--brick)}
.feature-test-label{margin-top:.25rem;font:650 .72rem/1.2 var(--sans);color:var(--brick)}
.feature-line{font:italic 1rem/1.3 var(--serif);display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;max-width:32ch}
.feature-person:hover :is(strong,.feature-category),.feature-intro h2 a:hover{text-decoration:underline;text-underline-offset:.2em}
@media(max-width:900px){
 .spotlight-feature{grid-template-columns:minmax(0,1fr);gap:1.35rem}
 .feature-intro p{max-width:none}
 .feature-intro>div{gap:.65rem 1rem}
}
@media(max-width:600px){
 .feature-faces{grid-template-columns:repeat(min(2,var(--count)),minmax(0,1fr));row-gap:1.5rem}
 .feature-frame{max-width:145px}
 .feature-intro .cta,.feature-intro .feature-all{font-size:.92rem}
}
`;
