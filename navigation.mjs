// Shared navigation shell for the alumni site and WhatsApp pages.
const destinations=[['/','Home','⌂'],['/memories','Memories','▧'],['/people','Classmates','♧'],['/reunion','Reunion','▦']];
const secondaryFor=({galaxy=false,events=false}={})=>[...(events?.host?[['/reunion/review','Organiser review']]:[]),...(events?.spotlight?[['/spotlight','Spotlight Us']]:[]),...(events?.poty?[['/poty','POTY Awards']]:[]),['/time-capsule','Time Capsule'],['/photos-of-you','Photos of you'],...(galaxy?[['/galaxy','Who did I hang with?']]:[]),['/remembering-sachin','In Memoriam · Sachin'],['/wa/','WhatsApp Insights']];
const paths={Home:'M3 10 12 3l9 7v11h-6v-7H9v7H3z',Memories:'M3 4h18v16H3z M3 16l6-6 5 5 3-3 4 4 M16 8h.1',Classmates:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M22 21v-2a4 4 0 0 0-4-4 M16 3a4 4 0 0 1 0 8',Reunion:'M3 5h18v16H3z M3 10h18 M7 3v4 M17 3v4',More:'M3 6h18 M3 12h18 M3 18h18'};
const icon=label=>`<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[label]}"/></svg>`;
const featured=({lsd=false,tnite=false,fundraising=false}={})=>[
  ...(lsd?[['/lsd','LSD']]:[]),...(tnite?[['/tnite','T-NITE Wars']]:[]),...(fundraising?[['/fundraising','Giving Back']]:[])
];
const currentPage=(href,current)=>href===current?' aria-current="page"':'';
const links=(current,mobile=false)=>destinations.map(([href,label])=>`<a href="${href}"${currentPage(href,current)}>${mobile?icon(label)+'<span>'+label+'</span>':label}</a>`).join('');
const menu=(current,mobile,items)=>`<details class="nav-more"><summary${items.some(([href])=>href===current)?' aria-current="page"':''}>${mobile?icon('More'):''}<span>More</span></summary><div class="nav-more-panel"><strong>Explore our batch</strong>${items.map(([href,label])=>`<a href="${href}"${currentPage(href,current)}>${label}</a>`).join('')}</div></details>`;
export const navigationLinks=(current,features)=>{
  const tabs=featured(features), extra=secondaryFor(features);
  const summaryState=extra.some(([href])=>href===current)?' aria-current="page"'
    :tabs.some(([href])=>href===current)?' data-compact-current':'';
  const moreLink=([href,label],compact=false)=>`<a${compact?' class="nav-compact-feature"':''} href="${href}"${currentPage(href,current)}>${label}</a>`;
  return links(current)+tabs.map(([href,label])=>`<a class="nav-feature" href="${href}"${currentPage(href,current)}>${label}</a>`).join('')
    +`<details class="nav-more"><summary${summaryState}><span>More</span><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg></summary><div class="nav-more-panel"><strong>Explore our batch</strong>${tabs.map(item=>moreLink(item,true)).join('')}${extra.map(item=>moreLink(item)).join('')}</div></details>`;
};
export const mobileNavigation=(current,features)=>`<nav class="app-bottom-nav" aria-label="Mobile navigation">${links(current,true)}${menu(current,true,[...featured(features),...secondaryFor(features)])}</nav>`;
export const mobileNavCSS=String.raw`
body>nav.app-bottom-nav{display:none}
.nav-more{position:relative;margin:0}
.nav-more summary{list-style:none;cursor:pointer;margin:0}
.nav-more summary::-webkit-details-marker{display:none}
.nav-more-panel{position:absolute;right:0;top:100%;min-width:220px;padding:1rem;background:var(--paper);color:var(--ink);border:1px solid var(--line);border-radius:12px;box-shadow:0 10px 35px #0004;z-index:110}
.nav-more-panel strong{display:block;font-size:.78rem;text-transform:uppercase;letter-spacing:.08em;margin-bottom:.5rem}
.nav-more-panel a{display:block;padding:.7rem .4rem;color:var(--ink);text-decoration:none;border-radius:6px;white-space:normal}
.nav-more-panel a:hover,.nav-more-panel a[aria-current=page]{background:var(--tint);color:var(--brick)}
.member-site .bar .mast nav>.desktop-menu{margin:0;padding:0}
.member-site .bar .mast nav>:is(.notification-bell,.account){flex:none}
.member-site .desktop-menu>a{white-space:nowrap}
.desktop-menu>.nav-more>summary{display:flex;align-items:center;gap:.2rem;white-space:nowrap;padding:.45rem .7rem;border-bottom:2px solid transparent;font:600 .88rem var(--sans)}
.desktop-menu>.nav-more>summary:hover,.desktop-menu>.nav-more[open]>summary{color:var(--brick)}
.desktop-menu>.nav-more>summary[aria-current=page]{color:var(--brick);border-bottom-color:var(--brick)}
.bar .desktop-menu .nav-more-panel{margin:0;min-width:14rem;padding:.7rem;max-height:calc(100vh - 5rem);overflow-y:auto}
@media(min-width:1024px){
 .member-site .bar .mast{max-width:1440px;padding-inline:clamp(16px,2vw,32px)}
 .member-site .desktop-menu{gap:clamp(0px,.35vw,5px)}
 .member-site .desktop-menu>a{padding-inline:clamp(5px,.8vw,12px)}
 .desktop-menu .nav-more-panel>.nav-compact-feature{display:none}
}
@media (650px < width < 1024px){
 .member-site .desktop-menu>.nav-feature{display:none}
 .desktop-menu>.nav-more>summary[data-compact-current]{color:var(--brick);border-bottom-color:var(--brick)}
 .member-site .desktop-menu>a,.desktop-menu>.nav-more>summary{padding-inline:.45rem}
}
@media (650px < width <= 820px){.member-site .mast .wm-class{display:none}}
@media(max-width:650px){
 body.has-mobile-nav{padding-bottom:calc(66px + env(safe-area-inset-bottom,0px))}
 .member-site .desktop-menu,.member-site .mobile-menu{display:none}
 body>nav.app-bottom-nav{box-sizing:border-box;position:fixed;inset:auto 0 0;z-index:100;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));align-items:stretch;gap:0;width:100%;max-width:none;height:calc(66px + env(safe-area-inset-bottom,0px));margin:0;padding:0 env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px);border:0;border-top:1px solid var(--concrete);border-radius:0;background:var(--paper);color:var(--ink);box-shadow:0 -4px 16px #0002;transform:none;filter:none;backdrop-filter:none;isolation:isolate}
 body>nav.app-bottom-nav>a,body>nav.app-bottom-nav .nav-more>summary{box-sizing:border-box;display:flex;flex-direction:column;gap:4px;align-items:center;justify-content:center;min-width:0;height:65px;margin:0;padding:3px 0;border:0;border-top:3px solid transparent;border-radius:0;color:var(--ink);background:transparent;text-decoration:none;font:600 .72rem/1.1 var(--sans);white-space:nowrap}
 /* A page may resize chart SVGs globally. Keep navigation icons at their intended size. */
 body>nav.app-bottom-nav>a>svg,body>nav.app-bottom-nav .nav-more>summary>svg{display:block;flex:0 0 22px;width:22px;height:22px}
 body>nav.app-bottom-nav [aria-current=page],body>nav.app-bottom-nav details[open]>summary{color:var(--brick);border-top-color:var(--brick)}
 body>nav.app-bottom-nav .nav-more{position:static}
 body>nav.app-bottom-nav .nav-more-panel{position:absolute;inset:auto 0 100% 0;border-radius:20px 20px 0 0;padding:1.2rem 1.4rem;box-shadow:0 -12px 45px #0005;max-height:65vh;overflow:auto}
 body>nav.app-bottom-nav a:focus-visible,body>nav.app-bottom-nav summary:focus-visible{outline:2px solid var(--brick);outline-offset:-3px}
}
@media(max-width:360px){body>nav.app-bottom-nav>a,body>nav.app-bottom-nav .nav-more>summary{font-size:.65rem}}
@media print{body>nav.app-bottom-nav{display:none!important}body.has-mobile-nav{padding-bottom:0!important}}
`;
