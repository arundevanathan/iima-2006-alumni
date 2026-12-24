const shared=`
.py-kicker{font:500 .76rem/1.5 var(--mono);letter-spacing:.075em;text-transform:uppercase}
.py-mini{display:flex;align-items:end;justify-content:center;gap:.18em;font-size:clamp(1.5rem,3vw,3rem)}
.py-mini span,.py-arches>*{--rim:#c4573a}.py-mini span:first-child{--rim:#a64830}.py-mini span:nth-child(3){--rim:#4f5e3a}
:is(.py-mini,.py-arches)>:nth-child(2){--rim:#c98a3e}
:is(.py-mini,.py-arches)>:nth-child(3){--rim:#738553}
:is(.py-mini,.py-arches)>:nth-child(4){--rim:#a44d39}
:is(.py-mini,.py-arches)>:nth-child(5){--rim:#e4c08a}
.py-mini span{width:1.5em;height:1.9em;border-radius:2em 2em 0 0;padding-top:.13em;color:var(--ivory);background:var(--rim);text-align:center}
.py-mini span:nth-child(2),.py-mini span:nth-child(5){color:#071b2a}.py-mini span:nth-child(even){height:2.4em}.py-mini span:nth-child(3){height:3em}
`;
export const potyBannerCSS=shared+`
a.py-banner{display:flex;align-items:center;justify-content:space-between;gap:1rem;flex-wrap:wrap;padding:clamp(1.2rem,3vw,2.3rem);background:var(--indigo);color:var(--ivory);border:1px solid #e4c08a66;border-radius:var(--r);margin:1.5rem auto;line-height:1.35}
.py-banner .py-kicker,.py-banner strong{color:#e4c08a}
.py-banner strong{display:block;font:650 clamp(1.8rem,3vw,2.75rem)/1.1 var(--serif);margin:.3rem 0}
.py-banner i,.py-head i{font-size:.74em;font-weight:450}
.py-banner b{border-bottom:1px solid #e4c08a}
a.py-banner:hover b{color:#e4c08a}
@media(max-width:480px){.py-banner .py-mini{font-size:1.1rem}.py-banner strong i{display:block}}
`;
export const potyCSS=shared+`
.py{overflow-wrap:anywhere;line-height:1.4}
.py :is(h1,h2,p){margin:0}
.py-head,.py-stage,.py-medal{background:#0e2f45;color:#faf5e9;border:1px solid #e4c08a55;border-radius:var(--r)}
.py-head{padding:clamp(1rem,3vw,2.2rem) clamp(1rem,3vw,2.2rem) 0;overflow:hidden}
.py-top,.py-tools{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:.6rem}
.py-tabs{display:flex;gap:.25rem;border:1px solid #ffffff44;padding:3px;border-radius:8px}
.py-tabs a,.py-stage-controls>*{color:#faf5e9;padding:.6rem .8rem;font:600 .98rem/1.2 var(--sans);border-radius:5px}
.py-tabs a[aria-current],.py-tabs a:hover{color:#0e2f45;background:#faf5e9}
.py .py-kicker{color:var(--brick)}
.py :is(.py-head,.py-medal,.py-stage) .py-kicker{color:#e4c08a}
.py .py-head h1{font:650 clamp(2.3rem,5vw,4.5rem)/1.1 var(--serif);letter-spacing:-.025em;margin:.9rem 0 .4rem;color:#e4c08a}
.py-head p{font:italic 400 clamp(1.05rem,2vw,1.5rem)/1.35 var(--serif)}
.py .py-head>small{display:block;color:#e4c08a;margin-top:.65rem;font:600 .9rem/1.4 var(--sans)}
.py-arches{display:flex;gap:clamp(16px,2vw,28px);overflow:auto;padding:1.95rem 9px 0;scrollbar-width:none;scroll-snap-type:x proximity}
.py-arches>*{flex:1 0 145px;scroll-snap-align:center;display:grid;place-items:center;text-align:center;grid-template-rows:2.25rem 1fr auto;padding:1rem .55rem .8rem;background:#faf5e9;color:#0e2f45;border-radius:10rem 10rem 0 0;outline:4px solid var(--rim);outline-offset:3px;font-size:.92rem}
.py-arches>div{opacity:.85}
.py-arches b{color:#8b3f2f;overflow-wrap:normal;font:650 clamp(1rem,1.55vw,1.45rem)/1.12 var(--serif);text-wrap:balance}
.py-arches span:first-child{font-size:1.7rem;color:#986120}
.py-arches span:last-child{margin-top:.5rem}
.py-arches a:is([aria-current],:hover,:focus-visible){background:#e4c08a;color:#0e2f45}
.py-arches a:is([aria-current],:hover,:focus-visible) :is(span,b){color:#0e2f45}
.py-arches a:focus-visible{outline-color:white}
.py-tools,.py-note,.py-saved{background:var(--tint);padding:.7rem 1rem;border-radius:var(--r);margin-top:1rem;display:flex;flex-wrap:wrap;gap:.4rem}
.py .py-note,.py .py-saved{margin:1rem 0;font-weight:600}
.py-tools details[open]{flex:1 0 100%}
.py summary{font-weight:600;color:var(--brick)}
.py-layout{margin:1rem auto;display:grid;grid-template-columns:minmax(220px,30%) 1fr;gap:1rem;align-items:start}
.py-list,.py-card{min-width:0;background:var(--paper);border:1px solid var(--line);border-radius:var(--r);overflow:hidden}
.py-list h2,.py-list a{display:block;padding:.9rem 1.25rem;font-size:1.27rem}
.py-list a{border-top:1px solid var(--line);font:600 1.12rem var(--serif);color:var(--ink)}
.py-list a:is([aria-current],:hover){background:var(--brick-wash);box-shadow:inset 4px 0 var(--brick-fired)}
.py-list small{display:block;font:500 .93rem var(--sans);margin-top:.15rem}
.py-card{padding:clamp(1rem,3vw,2rem)}
.py-card h2{font-size:clamp(1.75rem,3vw,2.65rem);margin:.45rem 0}
.py-card p{margin:.6rem 0 1rem}
.py-empty{margin:1rem auto;text-align:center}
.py-switch{display:none}
.py label[hidden]{display:none}
.py-picker label+label{margin-top:.3rem}
.py label{font:600 1rem var(--sans);letter-spacing:0;text-transform:none;color:inherit}
.py :is(select,textarea,input,button){min-width:0;min-height:44px}
.py textarea{min-height:4.5rem}
.py form:has([name=action]:is([value=withdraw],[value=archive])) button{background:transparent;color:var(--brick);text-decoration:underline}
.py-edit{margin-top:1rem;border-top:1px solid var(--line);padding-top:.5rem}
.py-tools .py-edit{margin:0;padding:0;border:0}
.py .py-row{display:flex;align-items:center;gap:.8rem;padding:.8rem 1rem;border-radius:var(--r-sm);border:1px solid var(--line);margin:.55rem 0}
.py-row strong{margin-left:auto;white-space:nowrap}
.py label.py-row{cursor:pointer}
.py-row:is(:has(:checked),:has(input):hover,.py-win){background:var(--brick-wash);border-color:var(--brick-fired)}
.py .py-row input{min-height:0;flex:0 0 20px;width:20px;height:20px;margin:0;accent-color:var(--brick)}
.py-person{min-width:0}
.py-row small,.py-reason{display:block;font:400 1rem/1.4 var(--sans)}
.py-reason{margin-top:.5rem}
.py-prepare{background:var(--tint);padding:1rem;border-radius:var(--r)}
.py-prepare>.py-row{background:var(--paper);justify-content:space-between;padding:.25rem .75rem}
.py-prepare>.py-row form{margin:0}
.py-prepare>.py-row button{color:var(--brick);background:transparent;text-decoration:underline;padding:.5rem}
.py-prepare form:has([value="prepare"]){margin-top:1rem}
.py-timer{display:flex;align-items:center;gap:.55rem;color:var(--brick);font-weight:600;font-variant-numeric:tabular-nums}
.py-timer span{font:600 1.75rem/1.1 var(--mono);background:var(--brick-wash);border-radius:var(--r-sm);padding:.3em .45em;min-width:2.2em;text-align:center}
.py-stage .py-timer{color:#faf5e9;font-size:clamp(1.2rem,2vw,2.5rem);margin-bottom:2vh}
.py-stage .py-timer span{background:#e4c08a;color:#0e2f45;font-size:clamp(2.5rem,5vw,5rem);padding:.12em .28em}
.py-medal{padding:1.5rem .7rem;text-align:center;font:650 1.9rem/1.3 var(--serif)}
.py-medal .py-kicker{margin-bottom:.45rem}
.py-update{position:fixed;bottom:calc(75px + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);padding:.5rem 1rem;background:var(--ink);color:var(--paper);border-radius:var(--r);width:max-content;max-width:95%;z-index:11}
@media(max-width:740px){
.py-arches{margin:0 -1rem;padding:1.45rem 1rem 0}
.py-arches>*{flex-basis:145px;padding:.4rem .4rem .65rem;grid-template-rows:2rem 1fr auto}
.py-arches span:last-child{margin-top:.3rem}
.py-tabs{width:100%}.py-tabs a{flex:1;text-align:center;padding:.6rem .15rem;font-size:.92rem}
.py .py-kicker{font-size:.69rem}
.py-head i{display:block}
.py-list{display:none}.py-layout{display:block}
.py .py-switch{display:block;margin:0 0 1rem}
.py form button{width:100%}
}
body.member-site:has(.py-stage),body.member-site:has(.py-stage)>main{max-width:none;margin:0;padding:0;border:0;border-radius:0;background:#0e2f45}
body:has(.py-stage)>:is(.bar,footer,nav){display:none}
.py-stage{min-height:100dvh;border:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:5rem 7vw;box-shadow:inset 0 0 0 1vmin #0e2f45,inset 0 0 0 1.2vmin #e4c08a}
.py-stage-controls{position:absolute;right:3vw;top:2vmin}
.py-stage-controls>*{background:transparent;color:#faf5e9cc}
.py-stage-controls>*:hover{background:#fff2;color:white}
.py .py-stage h1{font:650 clamp(2.5rem,6vw,8rem)/1.08 var(--serif);letter-spacing:-.02em;margin:2vh 0;color:#e4c08a}
.py-stage p{font:italic 400 clamp(1.25rem,2vw,3rem)/1.25 var(--serif);margin-bottom:4vh}
.py .py-stage .py-kicker{font-size:clamp(.9rem,1.75vw,2rem)}
.py-stage .py-scores{display:flex;justify-content:center;gap:1.2vw;margin-top:2vh;flex-wrap:wrap}
.py-stage .py-row,.py-champ{color:#0e2f45;background:#faf5e9;font:600 clamp(1.5rem,2.5vw,4rem)/1.2 var(--serif);padding:1.25vw 2vw;max-width:100%}
.py-champ{font-size:clamp(2rem,5vw,7rem);margin:2vh 0;border-radius:5px;outline:3px solid #c98a3e;outline-offset:5px}
@media(prefers-reduced-motion:no-preference){.py-champ{animation:py-reveal .6s ease-out both}@keyframes py-reveal{from{opacity:0;transform:translateY(16px)}}}
.py-head small a,.py-demo .py-top a{color:inherit;text-decoration:underline;text-underline-offset:.18em}
.py-demo{background:var(--paper);color:var(--ink);padding:1rem;border:1px solid var(--line);border-top:4px solid var(--brick-fired);border-radius:var(--r);margin-bottom:1rem;font:500 .93rem/1.45 var(--sans)}
.py-demo strong{font:650 1.55rem/1 var(--serif);color:var(--brick)}
.py .py-skip,.py .py-return{display:block;width:fit-content;font-weight:600;color:var(--brick);text-decoration:underline;text-underline-offset:.2em}
.py .py-skip{margin-top:.85rem}.py .py-return{margin-bottom:.8rem;font-size:.9rem}
.py-demo{scroll-margin-top:5rem}
.py-demo p{margin:.5rem 0 .8rem}
.py-previews{display:grid;grid-template-columns:repeat(8,1fr);gap:.35rem}
.py-previews a{font-weight:600;background:var(--tint);color:var(--ink);border-radius:var(--r-sm);text-align:center;padding:.45rem .1rem}
.py-previews span{display:block;font:500 .74rem/1.5 var(--mono)}
.py-previews a:is(:hover,[aria-current]){background:#963f2e;color:white}
.py[data-demo] .py-stage{position:relative}
.py #poty{scroll-margin-top:5rem}
.py[data-demo]:has(.py-stage) .py-demo{max-width:1200px;margin:1rem auto}
@media(max-width:960px){.py-previews{grid-template-columns:repeat(4,1fr)}}
@media(max-width:520px){.py-demo{padding:.7rem;font-size:.84rem}.py-previews a{font-size:.78rem}.py-previews{gap:.22rem}.py[data-demo] .py-stage-controls>*{font-size:.84rem;padding:.5rem}}
`;
