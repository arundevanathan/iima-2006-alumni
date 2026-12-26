import {memorialName} from './memorial.mjs';

// Start with the roster so a missing login, contact or pledge never drops a classmate.
// The reunion tracker is authoritative. Respect the same attendance privacy as /people.
export function followUpRows(all){
  return all(`SELECT r.id,r.name,coalesce(nullif(trim(n.value),''),r.nickname) AS nickname,
    coalesce(nullif(trim(d.value),''),r.dorm) AS dorm,s.section,c.email,p.mobile,
    CASE WHEN m.attendance_private=1 THEN 'private'
         ELSE coalesce(t.status,a.status,'unknown') END AS attendance,
    i.member IS NOT NULL AS iima, h.member IS NOT NULL AS sharanya
    FROM roster r
    LEFT JOIN members m ON m.id=r.id
    LEFT JOIN roster_sections s ON s.member=r.id
    LEFT JOIN profile_fields n ON n.member=r.id AND n.field='nickname'
    LEFT JOIN profile_fields d ON d.member=r.id AND d.field='dorm'
    LEFT JOIN reminder_contacts c ON c.batchmate_id=r.id
    LEFT JOIN reminder_mobiles p ON p.batchmate_id=r.id
    LEFT JOIN reunion_tracker t ON t.member=r.id
    LEFT JOIN attendance a ON a.member=r.id
    LEFT JOIN fundraising_pledges i ON i.member=r.id AND i.cause='iima'
    LEFT JOIN fundraising_pledges h ON h.member=r.id AND h.cause='sharanya'
    WHERE lower(trim(r.name)) NOT IN (lower(?),'test') AND coalesce(m.suspended,0)=0
    ORDER BY r.name COLLATE NOCASE,r.id`,memorialName);
}

const attendanceLabels={attending:'Attending',declined:'Not attending',unknown:'Unconfirmed',private:'Private'};

function contact(row,e){
  const email=(row.email||'').trim(), mobile=(row.mobile||'').trim();
  const digits=mobile.replace(/[\s()+-]/g,'');
  const phone=/^[1-9]\d{7,14}$/.test(digits)
    ? `<div><a href="tel:+${digits}">+${digits}</a> <a class="fu-wa" href="https://wa.me/${digits}" target="_blank" rel="noopener noreferrer">WhatsApp</a></div>`
    : e(mobile);
  const mail=email ? `<a href="mailto:${encodeURIComponent(email).replace('%40','@')}">${e(email)}</a>` : '';
  return phone||mail ? phone+mail : '<small>No contact on file</small>';
}

function person(row,e){
  const info=[row.nickname,row.section&&'Section '+row.section,row.dorm&&'Dorm '+row.dorm].filter(Boolean);
  const status=key=>`<span class="fu-status" data-yes="${row[key]?'yes':'no'}"><small>${key==='iima'?'IIMA':'Sharanya'} </small>${row[key]?'Yes':'No'}</span>`;
  return `<li data-attendance="${e(row.attendance)}" data-pledges="${row.iima?'1':'0'}${row.sharanya?'1':'0'}">
    <div class="fu-name"><a href="/people/${row.id}">${e(row.name)}</a><small>${info.map(e).join(' · ')}</small></div>
    <div class="fu-contact">${contact(row,e)}</div>
    <span class="fu-attendance">${attendanceLabels[row.attendance]}</span>
    ${status('iima')}${status('sharanya')}
  </li>`;
}

export function followUpPage(rows,e){
  return `<div class="giving-page fu">
    <style>${styles}</style>
    <a class="fu-back" href="/fundraising#fundraising-admin">← Back to Giving Back</a>
    <header><p class="giving-label">Fundraising admin</p><h1>Pledge follow-up</h1>
      <p>Yes means a pledge is on file. Payment is unverified.</p></header>
    <div class="fu-filters">
      <label>Find a batchmate<input id="fu-query" type="search" placeholder="Name, dorm, section or contact" autocomplete="off"></label>
      <label>Pledge status<select id="fu-pledge">
        <option value="">Everyone</option>
        <option value="10 01 11">Any pledge</option>
        <option value="11">Both causes</option>
        <option value="00">Neither cause</option>
        <optgroup label="IIMA"><option value="10 11">IIMA pledged</option><option value="00 01">No IIMA pledge</option><option value="10">IIMA only</option></optgroup>
        <optgroup label="Sharanya"><option value="01 11">Sharanya pledged</option><option value="00 10">No Sharanya pledge</option><option value="01">Sharanya only</option></optgroup>
      </select></label>
      <label>Reunion<select id="fu-attendance"><option value="">All statuses</option>
        ${Object.entries(attendanceLabels).filter(([key])=>rows.some(r=>r.attendance===key)).map(([key,label])=>`<option value="${key}">${label}</option>`).join('')}
      </select></label>
    </div>
    <div class="fu-meta"><strong id="fu-count" role="status">${rows.length} of ${rows.length} batchmates</strong>
      <button type="button" id="fu-reset">Clear filters</button></div>
    <div class="fu-list">
      <div class="fu-head"><span>Batchmate</span><span>Contact</span><span>Reunion</span><span>IIMA</span><span>Sharanya</span></div>
      <ul>${rows.map(row=>person(row,e)).join('')}</ul>
      <p id="fu-empty" hidden>No matches. Try a different name or clear the filters.</p>
    </div>
    <script defer src="/fundraising/admin/follow-up.js"></script>
  </div>`;
}

// Keep searches (including phone numbers) out of URLs, history and request logs.
export const followUpScript=`(()=>{
  const get=id=>document.getElementById('fu-'+id);
  const query=get('query'),pledge=get('pledge'),attendance=get('attendance');
  const people=Array.from(document.querySelectorAll('.fu-list li'),el=>({
    el,search:Array.from(el.querySelectorAll('.fu-name a,.fu-name small,.fu-contact a'),item=>item.textContent).join(' ').toLowerCase()
  }));
  function update(){
    const input=query.value.trim().toLowerCase();
    const term=/^[+0-9() -]+$/.test(input) ? input.replace(/[^0-9]/g,'') : input;
    const allowed=pledge.value.split(' ');
    let count=0;
    for(const {el,search} of people){
      el.hidden=!!((pledge.value&&!allowed.includes(el.dataset.pledges))||
        (attendance.value&&attendance.value!==el.dataset.attendance)||!search.includes(term));
      if(!el.hidden)count++;
    }
    get('count').textContent=count+' of '+people.length+' batchmates';
    get('empty').hidden=count!==0;
  }
  query.addEventListener('input',update);
  for(const select of [pledge,attendance])select.addEventListener('change',update);
  get('reset').addEventListener('click',()=>{
    query.value=pledge.value=attendance.value='';
    update();
  });
  window.addEventListener('pageshow',update);
  update();
})();`;

const styles=`
.fu{--cols:minmax(0,1fr) minmax(0,1.3fr) 8rem 4rem 5rem}
.fu .fu-back{font-size:.9rem;color:var(--brick)}
.fu header{margin:1rem 0;border-top:4px solid transparent;border-image:var(--class-rule) 1;padding-top:1.1rem}
.fu header h1{font:650 clamp(2rem,5vw,3.4rem)/1.08 var(--serif);letter-spacing:-.04em;margin:.1rem 0 .4rem}
.fu header p{margin:0}.fu header p:last-child,.fu small{color:var(--muted)}
.fu-filters{display:grid;grid-template-columns:1.4fr 1fr 1fr;gap:.8rem}
.fu-filters label{display:grid;gap:.3rem;min-width:0;font-size:.86rem;font-weight:650;margin:0}
.fu-filters :is(input,select){min-width:0;width:100%;font:400 1rem var(--sans);padding:.65rem;border-radius:.65rem;background:var(--paper);color:var(--ink);border:1px solid var(--line);margin:0}
.fu-meta{display:flex;align-items:center;justify-content:space-between;margin:.5rem 0;font-size:.92rem}
.fu #fu-reset{font-size:.88rem;padding:.65rem .4rem;background:none;color:var(--brick);border:0;text-decoration:underline}
.fu-list{border:1px solid var(--line);border-radius:1rem;background:var(--paper);overflow:hidden}
.fu-list ul{padding:0;margin:0;list-style:none}
.fu-head,.fu-list li{display:grid;grid-template-columns:var(--cols);gap:.7rem;align-items:center;padding:.8rem 1rem;font-size:.9rem}
.fu-head{background:var(--tint);font-weight:700;font-size:.85rem}
.fu-list li+li{border-top:1px solid var(--line)}
.fu-list [hidden]{display:none}
.fu-name,.fu-contact{overflow-wrap:anywhere}
.fu-name a{color:var(--ink);font-weight:700;font-size:1rem}
.fu-name small,.fu-contact>a{display:block}
.fu-contact a{color:var(--brick);display:inline-block;padding:.2rem 0}
.fu-contact .fu-wa{font-size:.8rem;text-decoration:underline;margin-left:.4rem}
.fu-status small{display:none}.fu-status{color:var(--muted)}
.fu-status[data-yes=yes],.fu-list [data-attendance=attending] .fu-attendance{color:var(--sage);font-weight:700}
.fu-head span:nth-last-child(-n+2),.fu-status{text-align:center}
#fu-empty{padding:1rem;text-align:center}
@media(max-width:800px){
  .fu-filters{grid-template-columns:1.15fr 1fr}.fu-filters label:first-child{grid-column:1/-1}
  .fu-head{display:none}.fu-list li{grid-template-columns:1fr 1fr;gap:.4rem;padding:1rem}
  .fu-name,.fu-contact{grid-column:1/-1}.fu-attendance{grid-column:1/-1;grid-row:2;font-size:.85rem}
  .fu-status small{display:inline;font-size:inherit;margin-right:.35rem;font-weight:400}
  .fu-status{background:var(--tint);border-radius:.45rem;padding:.35rem .2rem}
  .fu-contact a{padding:.45rem 0}
}
`;
