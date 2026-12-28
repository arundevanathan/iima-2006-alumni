// Only the signed-in routes in worker.mjs may supply me and host.
export const groups=['Communication Ustaads','Batch Jodis','The Transformers','Dorm/Section Battles'];
const kinds=['single','pair','dorm_pct','dorm_count','section'];
const polled=kind=>kind==='single'||kind==='pair';
// A preloaded pair ballot can also include a whole group without dummy roster records.
const groupName=(kind,key)=>kind==='pair' && /^group:[^\x00-\x1f]{1,80}$/u.test(key) ? key.slice(6).trim() : '';
// A shortlist with a prepared slate is open to advance votes and additions.
// The ordinary host-only shortlist has no prepared slate.
const advance=a=>a.phase==='shortlist' && polled(a.kind) && a.prepared!=='[]';
const rosterSQL=`SELECT r.id,r.name,r.nickname,r.dorm FROM roster r LEFT JOIN members m ON r.id=m.id
  WHERE lower(trim(r.name))<>'sachin kumar suman' AND coalesce(m.suspended,0)=0 ORDER BY r.name COLLATE NOCASE`;
const dormSQL=`SELECT trim(r.dorm) AS dorm,count(*) AS size,sum(CASE WHEN t.status='attending' THEN 1 ELSE 0 END) AS attending
  FROM roster r LEFT JOIN reunion_tracker t ON t.member=r.id WHERE trim(coalesce(r.dorm,''))!=''
  AND lower(trim(r.name))<>'sachin kumar suman' GROUP BY trim(r.dorm) ORDER BY CAST(r.dorm AS INTEGER)`;

function dormStandings(rows,kind) {
  const ranked=rows.map(({dorm,size,attending})=>({
    key:dorm, label:(/^\d+$/.test(dorm)?'Dorm ':'')+dorm+' · '+attending+' of '+size+' attending',
    score:kind==='dorm_pct'?100*attending/size:attending
  })).sort((a,b)=>b.score-a.score);
  return ranked.map(({key,label,score})=>({key,label,votes:Number(score.toFixed(1)),winner:score>0&&score===ranked[0].score}));
}

// Use the database clock at the instant a ballot opens or a vote is recorded.
// Only the first reader after expiry changes phase. No client timer is trusted.
const clock="CAST(ROUND((julianday('now')-2440587.5)*86400000) AS INTEGER)";
const duration=60000;
async function closeExpired(one){
  await one(`UPDATE poty_awards SET phase='closed',updated=updated+${duration},version=version+1
    WHERE phase='voting' AND updated+${duration}<=${clock} RETURNING id`);
}
export async function potyState(one){
  const read=()=>one(`SELECT stamp, a.id AS active, a.updated+${duration}-${clock} AS remaining,
    (SELECT count(*) FROM poty_votes v WHERE v.award=a.id) AS turnout
    FROM poty_state s LEFT JOIN poty_awards a ON a.phase='voting' WHERE s.id=1`);
  let state=await read();
  if(state.active && state.remaining<=0){
    await closeExpired(one);
    state=await read();
  }
  return {stamp:state.stamp+'-'+state.turnout,active:state.active,remaining:state.remaining};
}

// Winners the batch has already seen, for the Home banner. The hold matches the projector's reveal.
// The section award is left out because the banner shows the T-Nite placings itself.
export async function potyWinners(all) {
  const awards=await all(`SELECT id,title,kind,finalists FROM poty_awards
    WHERE phase='revealed' AND kind!='section' AND updated+11000<=${clock} ORDER BY id`);
  const votes=awards.length?await all('SELECT award,candidate,count(*) AS n FROM poty_votes GROUP BY award,candidate'):[];
  return awards.map(({id,title,kind,finalists})=>{
    const counts=new Map(votes.filter(v=>v.award===id).map(v=>[v.candidate,v.n]));
    const picks=JSON.parse(finalists), high=Math.max(0,...picks.map(c=>counts.get(c.key)||0));
    const winners=picks.filter(c=>polled(kind)?high>0&&counts.get(c.key)===high:c.winner);
    return {id,title,winners:winners.map(({key,label})=>({label,
      members:polled(kind)&&!groupName(kind,key)?key.split(':').map((id,i)=>({id:Number(id),name:label.split(' & ')[i]||label})):[]}))};
  }).filter(a=>a.winners.length);
}

export async function potyModel({one,all,view,me,host,focus,notice=''}) {
  const managing=host&&view==='host', stage=view==='stage';
  const {stamp,remaining}=await potyState(one);
  const [rows,roster,noms,votes,mine,dorms]=await Promise.all([
    all(`SELECT id,category,title,description,kind,phase,version,finalists,updated,prepared FROM poty_awards
      WHERE phase!='archived' AND (?=1 OR phase!='draft') ORDER BY id`,+managing),
    stage?[]:all(rosterSQL),
    stage?[]:all(`SELECT award,candidate,reason,(member=?) AS own FROM poty_nominations
      WHERE member=? OR ?=1 OR award IN
        (SELECT id FROM poty_awards WHERE phase='shortlist' AND prepared!='[]')`,me,me,+managing),
    all(`SELECT award,candidate,count(*) AS n FROM poty_votes GROUP BY award,candidate`),
    stage?[]:all('SELECT award,candidate FROM poty_votes WHERE member=?',me),
    managing?all(dormSQL):[]
  ]);
  const names=new Map(roster.map(p=>[p.id,p.name]));
  const label=key=>key.split(':').map(id=>names.get(Number(id))||'Unavailable classmate').join(' & ');
  // The projector follows the most recent presentation unless a timer is running.
  const active=rows.find(a=>a.phase==='voting')||rows.filter(a=>['revealed','closed'].includes(a.phase) ||
    (advance(a) && a.finalists!=='[]')).sort((a,b)=>b.updated-a.updated)[0];
  const awards=rows.map(({category:group,finalists,updated,prepared,...a})=>{
    const early=advance({...a,prepared});
    const picks=JSON.parse(finalists);
    const own=noms.find(n=>n.award===a.id&&n.own);
    const ballot=mine.find(v=>v.award===a.id)?.candidate;
    const counts=new Map(votes.filter(v=>v.award===a.id).map(v=>[v.candidate,v.n]));
    const total=[...counts.values()].reduce((sum,n)=>sum+n,0);
    // Give the projector time to finish its reveal before showing results on phones.
    const hold=view==='play' && a.phase==='revealed' ? Math.max(0,Math.min(11000,updated+11000-Date.now())) : 0;
    const reveal=(a.phase==='revealed'&&!hold)||(managing&&a.phase==='closed');
    const candidates=[];
    const presenting=early && active?.id===a.id;
    if(presenting && stage){
      candidates.push(...picks);
    }else if(early){
      const keys=new Set(JSON.parse(prepared));
      for(const n of noms)if(n.award===a.id)keys.add(n.candidate);
      for(const key of keys)candidates.push({key,label:groupName(a.kind,key)||label(key)});
    }else if(!polled(a.kind)) {
      if(reveal)candidates.push(...picks);
      else if(managing&&a.phase==='draft'&&a.kind!=='section')candidates.push(...dormStandings(dorms,a.kind));
    }else if(['voting','closed','revealed'].includes(a.phase)){
      const high=Math.max(0,...counts.values());
      for(const {key,label} of picks)candidates.push({key,label,votes:reveal?(counts.get(key)||0):null,
        winner:reveal&&high>0&&counts.get(key)===high});
    }else if(managing){
      const pool=new Map();
      for(const n of noms.filter(n=>n.award===a.id)){
        if(!pool.has(n.candidate))pool.set(n.candidate,{key:n.candidate,label:label(n.candidate),nominations:0,reasons:[],selected:false});
        const candidate=pool.get(n.candidate);
        candidate.nominations++;
        if(n.reason)candidate.reasons.push(n.reason);
      }
      candidates.push(...[...pool.values()].sort((a,b)=>b.nominations-a.nominations||a.label.localeCompare(b.label)));
    }
    return {...a,group,hold,presenting,phase:early?'early':a.phase,remaining:a.phase==='voting'?Math.max(0,Math.ceil(remaining/1000)):null,
      prepared:managing?JSON.parse(prepared).map(key=>({key,label:groupName(a.kind,key)||label(key)})):[],
      choice:a.kind==='section'&&reveal?picks[0]?.key||null:ballot||null,total,
      mine:own?{key:own.candidate,label:label(own.candidate),reason:own.reason}:null,
      candidates:candidates.map(c=>({nominations:0,reasons:[],votes:null,winner:false,selected:true,...c}))};
  });
  return {view,host,groups,awards,people:roster,stamp,notice,
    focus:stage ? active?.id||0 : awards.some(a=>a.id===focus)?focus:active?.id||awards.find(a=>a.phase==='nominations')?.id||awards[0]?.id||0};
}

const clean=(f,key)=>String(f.get(key)??'').trim().replace(/\s+/gu,' ');
const number=value=>/^[1-9]\d{0,9}$/.test(value)?Number(value):0;
export async function potyAction(ctx,f) {
  const {one,all,me,host}=ctx;
  const action=f.get('action'), id=number(f.get('id')), version=number(f.get('version'));
  const fail=notice=>({ok:false,notice,id});
  const saved=(notice,newId=id)=>({ok:true,notice,id:newId});
  const stale=()=>fail('This award has changed. Check the latest round and try again.');
  const changed=(row,msg)=>row?saved(msg):stale();
  if(!me||(!host&&!['nominate','withdraw','vote'].includes(action)))return fail('Only an organiser can run the awards.');
  const now=Date.now();
  if(action==='openAll'){
    const opened=await all(`UPDATE poty_awards SET phase='nominations',version=version+1,updated=?
      WHERE phase='draft' AND prepared='[]' AND kind IN ('single','pair')
        AND EXISTS(SELECT 1 FROM reunion_launch WHERE section='poty')=? RETURNING id`,now,Number(!!ctx.live));
    return opened.length?saved('Nominations opened for '+opened.length+' awards.',opened[0].id):fail('There are no draft polls to open.');
  }
  if(action==='start'||action==='restart'||(action==='phase'&&f.get('next')==='voting'))await closeExpired(one);
  const a=id?await one("SELECT * FROM poty_awards WHERE id=? AND phase!='archived'",id):null;
  // An advance vote posted as the host starts the timer is still a valid live vote.
  const crossed=action==='vote' && a?.phase==='voting' && a.prepared!=='[]' && a.version===version+1 && f.get('advance')==='yes';
  if(action!=='create'&&(!a||(!crossed&&a.version!==version)))return stale();
  const early=a && advance(a);
  if(action==='present' && !early)return stale();
  if(early && !['nominate','vote','start','present'].includes(action))return stale();
  if(action==='create'||action==='edit'){
    const title=clean(f,'title'),description=clean(f,'description'),group=f.get('group'),kind=f.get('kind')||a?.kind;
    if(a && kind!==a.kind && a.prepared!=='[]')return fail('Remove prepared nominees before changing the award type.');
    if(!groups.includes(group)||!kinds.includes(kind)||!title||title.length>60||description.length>180||/[\x00-\x1f]/.test(title+description))
      return fail('Choose a group and an award type, then add a short title and description.');
    try{
      const row=action==='create'
        ?await one(`INSERT INTO poty_awards(category,title,description,kind,updated) SELECT ?,?,?,?,?
          WHERE EXISTS(SELECT 1 FROM reunion_launch WHERE section='poty')=? RETURNING id`,group,title,description,kind,now,Number(!!ctx.live))
        :await one(`UPDATE poty_awards SET category=?,title=?,description=?,kind=?,updated=?,version=version+1
          WHERE id=? AND version=? AND phase='draft' RETURNING id`,group,title,description,kind,now,id,version);
      return row?saved('Award saved.',row.id):stale();
    }catch(error){
      if(/UNIQUE constraint failed: poty_awards.title/.test(error.message))return fail('An award with that title already exists.');
      throw error;
    }
  }
  if(action==='archive')return changed(await one(`UPDATE poty_awards SET phase='archived',version=version+1,updated=?
    WHERE id=? AND version=? AND phase='draft' RETURNING id`,now,id,version),'Draft removed.');
  if(['prepare','unprepare','start','restart','present'].includes(action)){
    if(!polled(a.kind))return stale();
    const keys=JSON.parse(a.prepared);
    const roster=new Map((await all(rosterSQL)).map(person=>[String(person.id),person.name]));
    if(action==='start'||action==='restart'||action==='present'){
      const restart=action==='restart';
      if(!early && a.phase!==(restart?'closed':'draft'))return stale();
      const extra=early?await all('SELECT candidate FROM poty_nominations WHERE award=? ORDER BY rowid',id):[];
      const slate=restart?JSON.parse(a.finalists).map(c=>c.key):[...new Set([...keys,...extra.map(n=>n.candidate)])];
      if(slate.length<2)return fail('Add at least two nominees to start voting.');
      if(!slate.every(k=>groupName(a.kind,k)||k.split(':').every(i=>roster.has(i))))return fail('A nominee is no longer available. Check the list first.');
      const finalists=slate.map(key=>({key,label:groupName(a.kind,key)||key.split(':').map(i=>roster.get(i)).join(' & ')}));
      if(action==='present'){
        // Store a display snapshot only. Keep open ballots and their version valid.
        const shown=await one(`UPDATE poty_awards SET updated=${clock},finalists=?
          WHERE id=? AND version=? AND phase='shortlist' AND prepared!='[]'
          AND NOT EXISTS(SELECT 1 FROM poty_awards WHERE phase='voting') RETURNING id`,
          JSON.stringify(finalists),id,version);
        return shown?saved('On the projector. The timer has not started.'):fail('Wait for the current vote to finish, then try again.');
      }
      const row=await one(`UPDATE poty_awards SET phase='voting',version=version+1,updated=${clock},finalists=?
        WHERE id=? AND version=? AND phase=?
          AND ((?=1 AND (SELECT count(*) FROM poty_nominations WHERE award=?)=?)
            OR (?=0 AND NOT EXISTS(SELECT 1 FROM poty_votes WHERE award=?)))
          AND NOT EXISTS(SELECT 1 FROM poty_awards WHERE phase='voting') RETURNING id`,
        JSON.stringify(finalists),id,version,a.phase,+early,id,extra.length,+early,id);
      return row?saved('Voting is open for 60 seconds.'):fail('Check for another open vote or an updated ballot.');
    }
    if(a.phase!=='draft')return stale();
    if(action==='prepare'){
      const ids=[number(f.get('first'))];
      if(a.kind==='pair')ids.push(number(f.get('second')));
      if(!ids.every(i=>i&&roster.has(String(i)))||new Set(ids).size!==ids.length)
        return fail(a.kind==='pair'?'Choose two different classmates.':'Choose a classmate.');
      const key=ids.sort((x,y)=>x-y).join(':');
      if(keys.includes(key))return fail('Already on this ballot.');
      keys.push(key);
    }else{
      const index=keys.indexOf(f.get('key'));
      if(index<0)return stale();
      keys.splice(index,1);
    }
    return changed(await one(`UPDATE poty_awards SET prepared=?,version=version+1,updated=?
      WHERE id=? AND version=? AND phase='draft' RETURNING id`,JSON.stringify(keys),now,id,version),
      action==='prepare'?'Nominee added to the ballot.':'Nominee removed.');
  }
  // Phase and version must still match at the instant of each write, even when a host closes a round concurrently.
  if(action==='nominate'){
    if(!early && a.phase!=='nominations')return stale();
    const pair=a.kind==='pair',ids=[number(f.get('first'))];
    if(pair)ids.push(number(f.get('second')));
    const reason=clean(f,'reason');
    if(reason.length>160||/[\x00-\x1f]/.test(reason))return fail('Keep the reason to 160 characters.');
    if(ids.includes(0)||new Set(ids).size!==ids.length)return fail(pair?'Choose two different classmates.':'Choose a classmate.');
    const key=ids.sort((x,y)=>x-y).join(':');
    if(early){
      // Additions are append-only since others can immediately vote for them.
      const row=await one(`INSERT INTO poty_nominations(award,member,candidate,reason)
        SELECT id,?,?,'' FROM poty_awards WHERE id=? AND version=? AND phase='shortlist' AND prepared!='[]'
        AND (SELECT count(*) FROM (${rosterSQL}) WHERE id IN (SELECT value FROM json_each(?)))=?
        AND NOT EXISTS(SELECT 1 FROM json_each(prepared) WHERE value=?)
        AND NOT EXISTS(SELECT 1 FROM poty_nominations WHERE award=? AND candidate=?)
        ON CONFLICT(award,member) DO NOTHING RETURNING award`,me,key,id,version,JSON.stringify(ids),ids.length,key,id,key);
      if(row)return saved('Nominee added to the ballot. Cast your vote separately below.');
      return fail('Check the latest ballot. Only one new nomination per person per award is allowed, and existing nominees cannot be added twice.');
    }
    const row=await one(`INSERT INTO poty_nominations(award,member,candidate,reason)
      SELECT id,?,?,? FROM poty_awards WHERE id=? AND version=? AND phase='nominations'
      AND (SELECT count(*) FROM (${rosterSQL}) WHERE id IN (SELECT value FROM json_each(?)))=?
      ON CONFLICT(award,member) DO UPDATE SET candidate=excluded.candidate,reason=excluded.reason RETURNING award`,
      me,key,reason,id,version,JSON.stringify(ids),ids.length);
    return changed(row,'Nomination saved. You can change it until nominations close.');
  }
  if(action==='withdraw')return changed(await one(`DELETE FROM poty_nominations WHERE member=? AND award=? AND
    EXISTS(SELECT 1 FROM poty_awards WHERE id=? AND version=? AND phase='nominations') RETURNING award`,me,id,id,version),'Nomination withdrawn.');
  if(action==='vote'){
    const key=clean(f,'key');
    if(early){
      const row=await one(`INSERT INTO poty_votes(award,member,candidate)
        SELECT id,?,? FROM poty_awards WHERE id=? AND version=? AND phase='shortlist' AND prepared!='[]'
          AND (EXISTS(SELECT 1 FROM json_each(prepared) WHERE value=?)
            OR EXISTS(SELECT 1 FROM poty_nominations WHERE award=? AND candidate=?))
        ON CONFLICT(award,member) DO UPDATE SET candidate=excluded.candidate RETURNING award`,me,key,id,version,key,id,key);
      return changed(row,'Vote saved. It counts in the final result. You can change it until the live round ends.');
    }
    const vote=await one(`INSERT INTO poty_votes(award,member,candidate)
      SELECT id,?,? FROM poty_awards WHERE id=? AND version=? AND phase='voting'
      AND updated+${duration}>${clock}
      AND EXISTS(SELECT 1 FROM json_each(finalists) WHERE json_extract(value,'$.key')=?)
      ON CONFLICT(award,member) DO UPDATE SET candidate=excluded.candidate RETURNING award`,me,key,id,a.version,key);
    if(!vote && (a.phase==='closed'||a.phase==='voting'&&a.updated+duration<=now))return fail('Time’s up. Voting has closed.');
    return changed(vote,'Vote saved. You can change it while the poll is open.');
  }
  if(action!=='phase')return fail('Choose an award action.');
  const next=f.get('next');
  let finalists=a.finalists;
  if(polled(a.kind)){
    if(a.phase==='voting'&&next==='shortlist'){
      const stopped=await one(`UPDATE poty_awards SET phase=CASE WHEN prepared='[]' OR EXISTS(SELECT 1 FROM poty_nominations WHERE award=poty_awards.id) THEN 'shortlist' ELSE 'draft' END,finalists='[]',updated=?,version=version+1
        WHERE id=? AND version=? AND phase='voting' AND NOT EXISTS(SELECT 1 FROM poty_votes WHERE award=?) RETURNING id`,now,id,version,id);
      return stopped?saved('Empty vote cancelled.'):fail('Voting has already started. Close the poll to preserve the votes.');
    }
    if(next==='nominations'&&a.prepared!=='[]')return fail('Remove the prepared names before opening nominations.');
    if(next==='revealed'&&!await one('SELECT 1 FROM poty_votes WHERE award=? LIMIT 1',id))return fail('No votes were cast. Restart the vote.');
    const transitions={draft:['nominations'],nominations:['shortlist','draft'],shortlist:['nominations','voting'],voting:['closed'],closed:['revealed']};
    if(!transitions[a.phase]?.includes(next))return stale();
    if(next==='voting'){
      const picks=[...new Set(f.getAll('pick').map(String))];
      if(picks.length<2)return fail('Choose at least two different finalists.');
      const options=await all('SELECT DISTINCT candidate FROM poty_nominations WHERE award=?',id);
      const names=new Map((await all(rosterSQL)).map(p=>[String(p.id),p.name]));
      if(!picks.every(k=>options.some(row=>row.candidate===k)&&k.split(':').every(v=>names.has(v))))return fail('Select finalists from the nominated classmates.');
      finalists=JSON.stringify(picks.map(key=>({key,label:key.split(':').map(v=>names.get(v)).join(' & ')})));
    }
    if(next==='closed'&&!await one('SELECT 1 FROM poty_votes WHERE award=? LIMIT 1',id))return fail('Wait for the first vote before closing the poll.');
  }else if(a.phase==='draft'&&next==='closed'){
    if(a.kind==='section'){
      const section=f.get('section');
      if(!['A','B','C','D'].includes(section))return fail('Select the winning section.');
      finalists=JSON.stringify([{key:section,label:'Section '+section,winner:true}]);
    }else finalists=JSON.stringify(dormStandings(await all(dormSQL),a.kind));
  }else if(a.phase!=='closed'||next!=='revealed')return stale();
  const row=await one(`UPDATE poty_awards SET phase=?,finalists=?,updated=${clock},version=version+1 WHERE id=? AND version=?
    AND (?!='voting' OR NOT EXISTS(SELECT 1 FROM poty_awards WHERE phase='voting'))
    AND (?!='draft' OR NOT EXISTS(SELECT 1 FROM poty_nominations WHERE award=?)) RETURNING id`,
    next,finalists,id,version,next,next,id);
  if(!row&&next==='voting')return fail('Close the current live poll before starting another one.');
  if(!row&&next==='draft')return fail('This award already has nominations. Keep them for the shortlist.');
  return changed(row,({draft:'Returned to drafts.',nominations:'Nominations are open.',shortlist:'Nominations closed. Choose the finalists.',voting:'The poll is live.',closed:'Results locked. Reveal them when you’re ready.',revealed:'Results revealed.'})[next]);
}

