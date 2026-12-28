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
  assert.match(after(await call('/spotlight/submission',classmate,submit({topic:'impact',line:'I host a quiz.'}))),/result=saved/);
  const original=stored(sqlite).revision;
  assert.match(after(await call('/spotlight/submission',admin,submit({revision:original,member:'2',line:'Attempted change'}))),/result=stale/);
  assert.match(after(await call('/spotlight/submission',classmate,submit({revision:original,line:'I now paint on canvas.'}))),/result=saved/);
  assert.match(after(await call('/spotlight/submission',classmate,submit({revision:original,action:'delete'}))),/result=stale/);
  const updated=await body(await call('/spotlight/2',admin));
  assert.match(updated,/I now paint on canvas\./);
  assert.match(updated,/I host a quiz\./);

  assert.match(after(await call('/spotlight/submission',classmate,submit({revision:stored(sqlite).revision,action:'delete'}))),/result=deleted/);
  assert.doesNotMatch(await body(await call('/spotlight/2',admin)),/I now paint on canvas\./);
  assert.match(after(await call('/spotlight/submission',classmate,submit({topic:'impact',revision:stored(sqlite,2,'impact').revision,action:'delete'}))),/result=deleted/);
  assert.equal((await call('/spotlight/2',admin)).status,404);
  assert.doesNotMatch(await body(await call('/spotlight',admin)),/href="\/spotlight\/2#line-/);
});

test('admin review groups supported lines and grants a spreadsheet-safe CSV to organiser admins only',async()=>{
  const {call,admin,classmate,sqlite}=await setup();
  assert.match(after(await call('/spotlight/submission',classmate,submit({line:'=1+1, "piano"'}))),/result=saved/);
  assert.match(after(await call('/spotlight/submission',admin,submit({topic:'fitness',line:'I run on Sundays.'}))),/result=saved/);
  sqlite.exec("INSERT INTO spotlight_submissions VALUES (1,'other','Retired topic line',1,'legacy')");
  assert.equal((await call('/spotlight/admin',classmate)).status,404);
  assert.equal((await call('/spotlight/admin/submissions.csv',classmate)).status,404);
  const html=await body(await call('/spotlight/admin',admin));
  assert.match(html,/2 lines from 2 classmates/);
  assert.doesNotMatch(html,/Retired topic line|review-other|Test spotlight/);
  assert.ok(html.indexOf('I run on Sundays.')<html.indexOf('=1+1, &quot;piano&quot;'));
  const csv=await call('/spotlight/admin/submissions.csv',admin);
  assert.equal(csv.status,200);
  assert.match(csv.headers.get('Content-Type'),/^text\/csv/);
  assert.equal(csv.headers.get('Cache-Control'),'private, no-store');
  assert.match(csv.headers.get('Content-Disposition'),/spotlight-us-submissions\.csv/);
  const csvText=await csv.text();
  assert.match(csvText,/"Celebrating the arts","Test Classmate","'=1\+1, ""piano"""/);
  assert.doesNotMatch(csvText,/Retired topic line|Ira Vardekar/);
  assert.doesNotMatch(await body(await call('/spotlight?topic=other',admin)),/Retired topic line|value="other"/);
});

test('bad inputs, cross-origin requests, and a missing migration are handled without writes',async()=>{
  const {call,classmate,env,sqlite}=await setup();
  for(const line of ['', ' '.repeat(100), 'x'.repeat(241), 'bad\0text']){
    assert.match(after(await call('/spotlight/submission',classmate,submit({line}))),/result=invalid/);
  }
  assert.equal((await call('/spotlight/submission',classmate,submit({topic:'invalid'}))).status,400);
  assert.equal((await call('/spotlight/submission',classmate,submit({topic:'other'}))).status,400);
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

test('sample spotlights are visible only to organisers before launch and never create submissions',async()=>{
  const {call,admin,classmate,sqlite}=await setup();
  const gallery=await body(await call('/spotlight',admin));
  assert.equal(gallery.match(/Test spotlight · Organisers only/g).length,4);
  assert.match(gallery,/href="\/reunion\/review"/);
  assert.match(gallery,/name="audience" value="review"/);
  const classmateGallery=await body(await call('/spotlight',classmate));
  assert.doesNotMatch(classmateGallery,/Test spotlight · Organisers only|\/spotlight\/sample\//);
  for(const topic of ['fitness','arts','impact','passion']){
    const path='/spotlight/sample/'+topic;
    assert.ok(gallery.includes('href="'+path+'"'));
    assert.equal((await call(path,classmate)).status,404);
    const detail=await body(await call(path,admin));
    assert.match(detail,/Test spotlight · Organisers only/);
    assert.ok(detail.includes('/assets/spotlight-'+topic+'.webp'));
    assert.match(detail,/href="\/spotlight">← Back to Spotlight Us/);
    assert.match(detail,/href="\/reunion\/review"/);
    const story=detail.split('<div class="spotlight-page spotlight-person">')[1];
    assert.doesNotMatch(story,/View profile|Edit your line/);
  }
  assert.equal((await call('/spotlight/sample/other',admin)).status,404);
  assert.equal(sqlite.prepare('SELECT count(*) AS total FROM spotlight_submissions').get().total,0);
});

test('launch clears review lines and old forms cannot publish to the batch',async()=>{
  const {call,admin,classmate,sqlite}=await setup();
  const trial=submit({audience:'review',line:'A trial line for review.'});
  assert.match(after(await call('/spotlight/submission',admin,trial)),/result=saved/);
  assert.equal((await call('/spotlight/submission',admin,submit({audience:'batch'}))).status,409);

  sqlite.exec("INSERT INTO reunion_launch VALUES ('spotlight',1,1,0)");
  assert.equal(stored(sqlite,1),undefined);
  assert.equal((await call('/spotlight/sample/arts',admin)).status,404);
  assert.equal((await call('/spotlight/submission',admin,trial)).status,409);
  assert.equal((await call('/spotlight/submission',admin,submit())).status,409);
  const liveGallery=await body(await call('/spotlight',classmate));
  assert.match(liveGallery,/name="audience" value="batch"/);
  assert.match(liveGallery,/Your name, photo and line will be visible to batchmates/);
  assert.doesNotMatch(liveGallery,/A trial line for review|Test spotlight · Organisers only/);

  const liveStory=await call('/spotlight/submission',classmate,submit({audience:'batch'}));
  assert.match(after(liveStory),/result=saved/);
  assert.match(await body(await call(after(liveStory),classmate)),/Your line is visible to batchmates/);
  const livePage=await body(await call('/spotlight',admin));
  assert.match(livePage,/I paint and &lt;sketch&gt; around town/);
  assert.doesNotMatch(livePage,/A trial line for review|Test spotlight · Organisers only|Organiser access · Sun/);
});
