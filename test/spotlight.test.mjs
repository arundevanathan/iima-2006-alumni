import assert from 'node:assert/strict';
import test from 'node:test';
import {fixture,body} from './fixture.mjs';
import worker from '../worker.mjs';

async function setup(options){
  const app=fixture(options);
  app.sqlite.exec("INSERT INTO reunion_event_access VALUES(1,1),(2,0)");
  const [admin,classmate]=await Promise.all([
    app.session(1,'aba124'),app.session(2,'aba225')
  ]);
  return {...app,admin,classmate};
}
const submit=(overrides={})=>({topic:'arts',line:'I paint and <sketch> around town.',revision:'',action:'save',...overrides});
const after=response=>response.headers.get('Location');
const stored=(db,member=2,topic='arts')=>db.prepare('SELECT line,revision FROM spotlight_submissions WHERE member=? AND topic=?').get(member,topic);

test('a classmate publishes one line per topic under their own name, can edit it, and can withdraw it',async()=>{
  const {call,admin,classmate,sqlite}=await setup();
  assert.equal(after(await call('/spotlight')),'/signin?next=%2Fspotlight');
  assert.equal(after(await call('/spotlight/2')),'/signin?next=%2Fspotlight%2F2');
  const empty=await body(await call('/spotlight?topic=impact',classmate));
  assert.match(empty,/value="impact" selected/);
  assert.match(empty,/Posting as <strong>Test Classmate<\/strong>/);
  assert.match(empty,/visible only to the five organisers during this trial/);

  const created=after(await call('/spotlight/submission',classmate,submit({member:'1',name:'Impersonated name'})));
  assert.match(created,/result=saved/);
  assert.match(await body(await call(created,classmate)),/href="\/spotlight\/2#line-arts">View your spotlight/);
  assert.equal(stored(sqlite,1),undefined);
  assert.equal(stored(sqlite)?.line,submit().line);
  const gallery=await body(await call('/spotlight',admin));
  assert.match(gallery,/href="\/spotlight\/2#line-arts"/);
  assert.match(gallery,/I paint and &lt;sketch&gt; around town\./);
  assert.match(gallery,/spotlight-entry-name">Test Classmate/);
  const publicProfile=await body(await call('/spotlight/2',admin));
  assert.match(publicProfile,/<h1>Test Classmate<\/h1>/);
  assert.match(publicProfile,/id="line-arts"/);
  assert.match(publicProfile,/href="\/people\/2">View profile/);
  assert.doesNotMatch(publicProfile,/Edit your line/);
  assert.match(await body(await call('/spotlight/2',classmate)),/Edit your line/);
  assert.equal((await call('/spotlight/1',classmate)).status,404);

  assert.match(after(await call('/spotlight/submission',classmate,submit())),/result=stale/);
  assert.match(after(await call('/spotlight/submission',classmate,submit({topic:'other',line:'I host a quiz.'}))),/result=saved/);
  const original=stored(sqlite).revision;
  assert.match(after(await call('/spotlight/submission',admin,submit({revision:original,member:'2',line:'Attempted change'}))),/result=stale/);
  assert.match(after(await call('/spotlight/submission',classmate,submit({revision:original,line:'I now paint on canvas.'}))),/result=saved/);
  assert.match(after(await call('/spotlight/submission',classmate,submit({revision:original,action:'delete'}))),/result=stale/);
  const updated=await body(await call('/spotlight/2',admin));
  assert.match(updated,/I now paint on canvas\./);
  assert.match(updated,/I host a quiz\./);

  assert.match(after(await call('/spotlight/submission',classmate,submit({revision:stored(sqlite).revision,action:'delete'}))),/result=deleted/);
  assert.doesNotMatch(await body(await call('/spotlight/2',admin)),/I now paint on canvas\./);
  assert.match(after(await call('/spotlight/submission',classmate,submit({topic:'other',revision:stored(sqlite,2,'other').revision,action:'delete'}))),/result=deleted/);
  assert.equal((await call('/spotlight/2',admin)).status,404);
  assert.doesNotMatch(await body(await call('/spotlight',admin)),/href="\/spotlight\/2#line-/);
});

test('admin review groups the published lines and grants a spreadsheet-safe CSV to admins only',async()=>{
  const {call,admin,classmate}=await setup();
  assert.match(after(await call('/spotlight/submission',classmate,submit({line:'=1+1, "piano"'}))),/result=saved/);
  assert.match(after(await call('/spotlight/submission',admin,submit({topic:'fitness',line:'I run on Sundays.'}))),/result=saved/);
  assert.equal((await call('/spotlight/admin',classmate)).status,404);
  assert.equal((await call('/spotlight/admin/submissions.csv',classmate)).status,404);
  const html=await body(await call('/spotlight/admin',admin));
  assert.match(html,/2 lines from 2 classmates/);
  assert.ok(html.indexOf('I run on Sundays.')<html.indexOf('=1+1, &quot;piano&quot;'));
  const csv=await call('/spotlight/admin/submissions.csv',admin);
  assert.equal(csv.status,200);
  assert.match(csv.headers.get('Content-Type'),/^text\/csv/);
  assert.equal(csv.headers.get('Cache-Control'),'private, no-store');
  assert.match(csv.headers.get('Content-Disposition'),/spotlight-us-submissions\.csv/);
  assert.match(await csv.text(),/"Celebrating the arts","Test Classmate","'=1\+1, ""piano"""/);
});

test('bad inputs, cross-origin requests, and a missing migration are handled without writes',async()=>{
  const {call,classmate,env,sqlite}=await setup();
  for(const line of ['', ' '.repeat(100), 'x'.repeat(241), 'bad\0text']){
    assert.match(after(await call('/spotlight/submission',classmate,submit({line}))),/result=invalid/);
  }
  assert.equal((await call('/spotlight/submission',classmate,submit({topic:'invalid'}))).status,400);
  const cross=new Request('https://test.example/spotlight/submission',{
    method:'POST',headers:{Cookie:classmate,Origin:'https://elsewhere.test'},body:new URLSearchParams(submit())
  });
  assert.equal((await worker.fetch(cross,env)).status,403);
  assert.equal(sqlite.prepare('SELECT count(*) AS total FROM spotlight_submissions').get().total,0);

  const preview=await setup({skip:['0041_spotlight.sql']});
  assert.match(await body(await preview.call('/spotlight',preview.classmate)),/Spotlight submissions are temporarily unavailable/);
  assert.equal((await preview.call('/spotlight/submission',preview.classmate,submit())).status,503);
  assert.equal((await preview.call('/spotlight/admin/submissions.csv',preview.admin)).status,503);
});
