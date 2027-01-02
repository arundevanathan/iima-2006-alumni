import assert from 'node:assert/strict';
import test from 'node:test';
import {fixture,body} from './fixture.mjs';

const award=(sqlite,id,{phase='revealed',title='Award '+id,picks=[],kind='single',updated=1000}={})=>
  sqlite.prepare('UPDATE poty_awards SET phase=?,title=?,kind=?,finalists=?,updated=? WHERE id=?').run(phase,title,kind,JSON.stringify(picks),updated,id);
const pick=(key,label,more={})=>({key,label,...more});
const vote=(sqlite,id,...votes)=>votes.forEach((candidate,i)=>sqlite.prepare('INSERT INTO poty_votes VALUES(?,?,?)').run(id,i+1,candidate));

test('home rolls the T-Nite placings and only the POTY winners a host has revealed',async()=>{
  const {call,session,sqlite}=fixture();
  const ck=await session(2,'aa1');
  sqlite.exec("INSERT INTO reunion_launch VALUES('poty',1,1,0)");
  award(sqlite,1,{title:'Best <Prof>',picks:[pick('1','Test Admin'),pick('2','Losing Name')]});
  vote(sqlite,1,'1');
  award(sqlite,2,{phase:'closed',picks:[pick('2','Sealed Name')]});vote(sqlite,2,'2');
  award(sqlite,3,{picks:[pick('2','Too Early')],updated:Date.now()+5000});vote(sqlite,3,'2');
  award(sqlite,4,{picks:[pick('1','Tie One'),pick('2','Tie Two')]});vote(sqlite,4,'1','2');
  award(sqlite,5,{kind:'pair',picks:[pick('group:The Gang','The Gang'),pick('1:2','A & B')]});vote(sqlite,5,'group:The Gang');
  award(sqlite,18,{kind:'dorm_pct',picks:[pick('1','Dorm 1',{winner:true}),pick('2','Dorm 2',{winner:false})]});
  award(sqlite,20,{kind:'section',title:'Section award',picks:[pick('A','Section A',{winner:true})]});
  const html=await body(await call('/',ck));
  const list=html.match(/<section class="winners"[\s\S]*?<ul>([\s\S]*?)<\/ul>/)[1];
  assert.match(list,/TNite Wars 2026[\s\S]*Winners<strong>Section A[\s\S]*Runners Up<strong>Section B[\s\S]*Third Place<strong>Section D/);
  assert.match(list,/Best &lt;Prof&gt;[\s\S]*Test Admin/);
  assert.match(list,/Joint winners[\s\S]*Tie One and Tie Two/);
  assert.match(list,/The Gang/);assert.match(list,/Dorm 1</);
  assert.doesNotMatch(list,/Losing Name|Sealed Name|Too Early|Dorm 2|Section award/);
  assert.match(list,/\/media\/seed\/2\?w=256/);
  assert.equal(list.match(/<li>/g).length,5);
  assert.match(html,/<ul aria-hidden="true" data-winners-copy hidden>[\s\S]*tabindex="-1"/);
  const order=['class="winners"','class="campus-hero"','class="giving-teaser"','class="home-memories"'].map(part=>html.indexOf(part));
  assert.ok(order[0]>0&&order.every((at,i)=>!i||order[i-1]<at),'winners, welcome, giving, memories');
  const main=html.match(/<main id="main" tabindex="-1">[\s\S]*<\/main>/)[0];
  assert.doesNotMatch(main,/Taj Amer|Freshly completed|looking to catch up|Who did I hang with|Literary Symposium|Remembering Sachin/);
  const hero=html.match(/<section class="campus-hero">[\s\S]*?<\/section>/)[0];
  assert.match(hero,/<div class="hero-actions"><a[^>]+data-compose-open>Share a memory<\/a><a[^>]+href="\/people\/2">Edit profile<\/a><\/div>/);
  assert.doesNotMatch(hero,/View agenda|Twenty years since/);
  assert.doesNotMatch(html,/class="spotlight-feature"|class="py-banner"|Enter T-NITE Wars/);
});

test('POTY winners stay off home until the awards are launched for the batch',async()=>{
  const {call,session,sqlite}=fixture();
  const ck=await session(2,'aa2');
  award(sqlite,1,{picks:[pick('1','Trial Winner')]});vote(sqlite,1,'1');
  const html=await body(await call('/',ck));
  assert.match(html,/TNite Wars 2026/);
  assert.doesNotMatch(html,/Trial Winner|href="\/(?:poty|tnite)/);
  assert.doesNotMatch(await body(await call('/')),/TNite Wars 2026/);
});
