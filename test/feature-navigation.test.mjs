import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture,body} from './fixture.mjs';
import {settings} from '../tnite-studio.mjs';

const routes=[['lsd','LSD']];
// Pages that stay live but are deliberately absent from every menu.
const hidden=['reunion','spotlight','poty','tnite','time-capsule'];
function nav(html) {
  const [desktop,desktopMore='']=(html.split('<div class="desktop-menu">')[1]||'').split('<details class="nav-more">');
  const mobile=html.split('aria-label="Mobile navigation">')[1]?.split('</nav>')[0]||'';
  const [mobileTabs,more='']=mobile.split('<details class="nav-more">');
  return {desktop,desktopMore,mobileTabs,more};
}
function links(html,{lsd=false,active}={}) {
  const {desktop,desktopMore,mobileTabs,more}=nav(html);
  for (const name of hidden) for (const part of [desktop,desktopMore.split('</details>')[0],mobileTabs,more])
    assert.ok(!part.includes(`href="/${name}"`),`${name} is back in a menu`);
  for (const [name,label] of routes) {
    const href=`href="/${name}"`;
    assert.ok(!mobileTabs.includes(href),`${name} added to the mobile tab bar`);
    if (!({lsd})[name]) {
      assert.ok(!desktop.includes(href),`Unexpected desktop ${name} link`);
      assert.ok(!desktopMore.includes(href),`Unexpected desktop More ${name} link`);
      assert.ok(!more.includes(href),`Unexpected mobile ${name} link`);
      continue;
    }
    const item=`${href}${active===name?' aria-current="page"':''}>${label}</a>`;
    assert.ok(desktop.includes(item),`Missing standalone desktop link for ${name}`);
    assert.ok(desktopMore.includes(`class="nav-compact-feature" ${item}`),`Missing compact desktop fallback for ${name}`);
    assert.ok(more.includes(item),`Missing link inside mobile More menu for ${name}`);
    if (active===name) assert.match(more,/^<summary aria-current="page">/);
  }
}
function article(sqlite,{published=0}={}) {
  sqlite.prepare('INSERT INTO literary_articles VALUES(?,?,?,?,?,?,?,?,?)')
    .run('memoir',2,'A Test Memoir','','','["One paragraph."]','[]',1,published);
}

test('private menu tabs match Home feature cards, without widening author or admin access',async()=>{
  const {sqlite,call,session}=fixture();
  const editor=await session(1,'f100'),author=await session(2,'f200');
  sqlite.exec(`INSERT INTO roster VALUES(3,'Another Admin','','');
    INSERT INTO members(id,role,invited) VALUES(3,'admin',1);
    INSERT INTO literary_reviewers VALUES(1);
    INSERT INTO tnite_editors VALUES(1),(3);`);
  const otherAdmin=await session(3,'f300');
  // Review access alone does not expose an empty issue or an unpublished T-NITE.
  links(await body(await call('/',editor)));
  article(sqlite);
  sqlite.exec("INSERT INTO literary_review_articles VALUES('memoir'); INSERT INTO tnite_reviewers VALUES(1);");
  const home=await body(await call('/',editor,null,{Accept:'text/html'}));
  assert.match(home,/<a href="\/lsd" class="lsd-action">Read the journal/);
  assert.match(home,/<main>[\s\S]*href="\/tnite"/);
  links(home,{lsd:true});
  links(await body(await call('/people',editor)),{lsd:true});
  links(await body(await call('/lsd',editor)),{lsd:true,active:'lsd'});
  links(await body(await call('/tnite',editor)),{lsd:true});
  for (const blocked of [author,otherAdmin]) {
    const html=await body(await call('/',blocked));
    assert.doesNotMatch(html,/Read the journal|href="\/tnite"/);
    links(html);
    links(await body(await call('/reunion',blocked)));
    assert.equal((await call('/lsd',blocked)).status,404);
    assert.equal((await call('/tnite',blocked)).status,404);
  }
  const story=await body(await call('/lsd/memoir',author,null,{'Sec-Purpose':'prefetch'}));
  assert.match(story,/A Test Memoir/);
  links(story);
  const guest=await call('/');
  const guestHtml=await body(guest);
  links(guestHtml);
  assert.doesNotMatch(guestHtml,/href="\/(?:lsd|tnite)"/);
});

test('published features appear independently and follow changes to state',async()=>{
  const {sqlite,call,session}=fixture();
  const classmate=await session(2,'f400');
  article(sqlite,{published:1});
  sqlite.exec("UPDATE literary_access SET audience='members' WHERE id=1");
  links(await body(await call('/people',classmate)),{lsd:true});
  sqlite.prepare("UPDATE tnite_state SET live=?,action='publish',revision=1,actor=1,changed=0")
    .run(JSON.stringify(settings('{}',[])));
  links(await body(await call('/reunion',classmate)),{lsd:true});
  const home=await body(await call('/',classmate));
  links(home,{lsd:true});
  assert.doesNotMatch(home,/Enter T-NITE Wars|<section class="tn-studio-teaser"/);
  assert.match(home,/class="winners"[\s\S]*class="giving-teaser"[\s\S]*class="lsd-teaser"/);
  assert.equal((await call('/tnite',classmate)).status,200);
  assert.equal((await call('/tnite/studio',classmate)).status,404);
  assert.equal((await call('/tnite/volunteers',classmate)).status,404);
  assert.equal((await call('/tnite')).headers.get('Location'),'/signin?next=%2Ftnite');
  links(await body(await call('/lsd/memoir',classmate,null,{'Sec-Purpose':'prefetch'})),
    {lsd:true,active:'lsd'});
  sqlite.exec("UPDATE literary_access SET audience='reviewers' WHERE id=1");
  links(await body(await call('/tnite',classmate)),{});
  sqlite.exec("UPDATE tnite_state SET live=NULL,action='save',revision=2,actor=1");
  links(await body(await call('/',classmate)));
});

test('Memories opens with a link to Photos of you',async()=>{
  const {call,session}=fixture();
  const html=await body(await call('/memories',await session(2,'f600')));
  assert.match(html.split('<main>')[1],/^<h1>Memories<\/h1><a class="your-photos-link" href="\/photos-of-you">/);
});

test('pages left out of the menu still open directly, and organisers keep their review link',async()=>{
  const {sqlite,call,session}=fixture();
  const host=await session(2,'f500');
  sqlite.exec('INSERT INTO reunion_event_access VALUES(2,1)');
  for (const path of ['/reunion','/spotlight','/poty','/poty/host']) links(await body(await call(path,host)));
  const {desktopMore,more}=nav(await body(await call('/',host)));
  for (const menu of [desktopMore,more]) assert.match(menu,/href="\/reunion\/review">Organiser review/);
});

test('link-only T-NITE accepts attendee and outside signups without listing the feature',async()=>{
  const {sqlite,call,session,env}=fixture();
  env.ACCESS_MODE='batch';
  const supporter=await session(1,'a111'),attendee=await session(2,'a222');
  sqlite.exec(`INSERT INTO roster_sections(member,section) VALUES(1,'D'),(2,'A');
    INSERT INTO reunion_tracker(member,status,spouse,children) VALUES(2,'attending',1,1);`);
  sqlite.prepare("UPDATE tnite_state SET live=?,action='publish',revision=1,actor=1,changed=0")
    .run(JSON.stringify(settings('{"listed":false,"signup":true}',[])));
  for(const cookie of [supporter,attendee]){
    for(const route of ['/','/reunion','/people']){
      const html=await body(await call(route,cookie));
      links(html);
      assert.doesNotMatch(html,/href="\/tnite(?:[#"/?])|Enter T-NITE Wars/);
    }
    const html=await body(await call('/tnite',cookie));
    links(html);
  }
  assert.equal((await call('/tnite/volunteer',attendee,{action:'save',self:'1',spouse:'1',kid:'0'})).status,303);
  assert.equal((await call('/tnite/support',supporter,{support:'add'})).status,303);
  assert.match(await body(await call('/tnite?volunteer=saved',attendee)),/on the board for Section A/);
  assert.match(await body(await call('/tnite?support=saved',supporter)),/has your moral support/);
  assert.equal(sqlite.prepare('SELECT count(*) AS n FROM tnite_volunteers').get().n,1);
  assert.equal(sqlite.prepare('SELECT count(*) AS n FROM tnite_outside_support').get().n,1);
  assert.equal((await call('/tnite/volunteers',attendee)).status,404);
});
