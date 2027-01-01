import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture,body} from './fixture.mjs';

test('the event allowlist controls banners, links, deep routes, scripts, forms and exports, even for an admin',async()=>{
  const {call,session,sqlite}=fixture();
  const admin=await session(1,'be1'),participant=await session(2,'be2');
  sqlite.exec('INSERT INTO reunion_event_access VALUES(2,1)');
  for(const path of ['/','/admin','/reunion','/people','/fundraising']){
    const html=await body(await call(path,admin));
    assert.doesNotMatch(html,/href="\/(spotlight|poty)/);
    if(path==='/reunion')assert.match(html,/Spotlight Us[\s\S]+POTY Awards/);
  }
  for(const path of ['/poty','/poty/host','/poty/stage','/poty/state','/poty/client.js','/spotlight','/spotlight/2','/spotlight/admin','/spotlight/admin/submissions.csv','/assets/spotlight-arts.webp']){
    assert.equal((await call(path,admin)).status,404,path);
    assert.equal((await call(path)).status,303);
  }
  for(const path of ['/poty/action','/spotlight/submission'])assert.equal((await call(path,admin,{action:'openAll'})).status,404);
  const reunion=await body(await call('/reunion',participant));
  assert.match(reunion,/href="\/poty"/);assert.match(reunion,/href="\/spotlight"/);
  assert.match(await body(await call('/poty/host',participant)),/Sabse Gyaani/);
  assert.equal((await call('/poty/action',participant,{action:'openAll',view:'host'})).status,303);
  assert.match(await body(await call('/poty',participant)),/Submit nomination/);
  sqlite.exec('DELETE FROM reunion_event_access');
  assert.equal((await call('/poty/host',participant)).status,404);
  assert.equal((await call('/spotlight',participant)).status,404);
  assert.doesNotMatch(await body(await call('/',participant)),/href="\/(poty|spotlight)/);
});

test('host to stage flow keeps nominee reasons private and never shows voting identities',async()=>{
  const {call,session,sqlite}=fixture();
  const host=await session(1,'f11'),player=await session(2,'f12');
  sqlite.exec('INSERT INTO reunion_event_access VALUES (1,1),(2,0)');
  // A voter who is not nominated: their name has no reason to appear on the projector.
  sqlite.exec("INSERT INTO roster VALUES(3,'Test Voter','D3','TV'); INSERT INTO members(id,role,invited) VALUES(3,'member',1)");
  const voter=await session(3,'f13');
  sqlite.exec('INSERT INTO reunion_event_access VALUES (3,0)');
  for(const p of ['/poty/host','/poty/stage'])assert.equal((await call(p,player)).status,404);
  const post=async(cookie,action,version,values={})=>{
    const f=new FormData();
    for(const [key,value] of Object.entries({action,id:1,version,...values}))for(const item of [value].flat())f.append(key,item);
    const r=await call('/poty/action',cookie,f);
    assert.equal(r.status,303);
  };
  await post(host,'phase',1,{next:'nominations'});
  await post(host,'nominate',2,{first:1,reason:'Private host comment'});
  await post(player,'nominate',2,{first:2});
  await post(host,'phase',2,{next:'shortlist'});
  await post(host,'phase',3,{next:'voting',pick:['1','2']});
  const state=async()=>JSON.parse(await body(await call('/poty/state',player))).stamp;
  const stamp=await state();
  await post(player,'vote',4,{key:1});
  await post(voter,'vote',4,{key:1});
  assert.notEqual(await state(),stamp);
  const screen=async()=>body(await call('/poty/stage',host));
  assert.doesNotMatch(await screen(),/Private host comment|data-mode="reveal"|class="ps-champs"/);
  await post(host,'phase',4,{next:'closed'});
  assert.doesNotMatch(await screen(),/Private host comment|data-mode="reveal"|class="ps-champs"/);
  await post(host,'phase',5,{next:'revealed'});
  const html=await screen();
  const champs=html.split('class="ps-champs"')[1].split('ps-confetti')[0];
  assert.match(champs,/<strong>Test Admin<\/strong><small>2 votes</);
  assert.doesNotMatch(champs,/Test Classmate/);
  // Nominees and their scores are shown; reasons and who voted are not.
  assert.doesNotMatch(html,/Private host comment|Test Voter/);
});
