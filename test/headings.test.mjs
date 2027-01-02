import assert from 'node:assert/strict';
import test from 'node:test';
import {fixture,body} from './fixture.mjs';
import {siteCSS} from '../views.mjs';

async function setup() {
  const f=fixture();
  f.sqlite.exec("UPDATE literary_access SET audience='members' WHERE id=1; INSERT INTO literary_reviewers VALUES(1);");
  // The menu only offers LSD once there is a story to read.
  f.sqlite.exec("INSERT INTO literary_articles VALUES('memoir',1,'Memoir','','Memoir','[\"Words.\"]','[]',1,1)");
  return {...f,admin:await f.session(1,'aa01'),member:await f.session(2,'aa02')};
}
const count=(html,re)=>(html.match(re)||[]).length;

function oneH1(html,path) {
  assert.equal(count(html,/<h1[\s>]/g),1,path+' has exactly one h1');
  const h2=html.search(/<h2[\s>]/);
  assert.ok(h2<0||html.search(/<h1[\s>]/)<h2,path+' h1 comes before any h2');
}
function skipLink(html,path) {
  assert.match(html,/<body[^>]*><a class="skip-link" href="#main">Skip to content<\/a>/,path+' skip link is first in body');
  assert.equal(count(html,/<main id="main" tabindex="-1">/g),1,path+' main target');
  assert.equal(count(html,/\sid="main"/g),1,path+' one #main');
}

const winner=sqlite=>{
  sqlite.exec("INSERT INTO reunion_launch VALUES('poty',1,1,0)");
  sqlite.prepare("UPDATE poty_awards SET phase='revealed',title='Best',finalists=?,updated=1000 WHERE id=1").run(JSON.stringify([{key:'1',label:'Test Admin'}]));
  sqlite.prepare('INSERT INTO poty_votes VALUES(1,1,?)').run('1');
};

test('Home has one h1, before the winners heading, and the hero title is not read twice',async()=>{
  for(const withWinners of [false,true]){
    const {call,sqlite,member}=await setup();
    if(withWinners)winner(sqlite);
    else sqlite.exec('UPDATE poty_awards SET phase=\'closed\'; DELETE FROM reunion_launch');
    const html=await body(await call('/',member));
    if(withWinners)assert.match(html,/id="winners-title"/);
    oneH1(html,'/');
    assert.match(html,/<div class="alumni-home"><h1 class="visually-hidden">Kal • Aaj • Aur Kal<\/h1>/);
    assert.match(html,/<div class="reunion-title" aria-hidden="true"><span>Kal<\/span>/);
    skipLink(html,'/');
  }
});

test('shared-layout pages have one h1 and a skip link',async()=>{
  const {call,member,admin}=await setup();
  for(const [path,cookie] of [['/memories',member],['/people',member],['/lsd/contribute',member],['/lsd/review?add=offline',admin],['/lsd/review',admin]]){
    const html=await body(await call(path,cookie));
    oneH1(html,path);
    skipLink(html,path);
  }
});

test('LSD writing screens keep LSD highlighted in the menu',async()=>{
  const {call,member,admin}=await setup();
  for(const [path,cookie] of [['/lsd/contribute',member],['/lsd/review?add=offline',admin],['/lsd/review',admin]]){
    const html=await body(await call(path,cookie));
    assert.match(html,/<body class="home [^"]*page-lsd/,path);
    assert.match(html,/href="\/lsd" aria-current="page"/,path);
  }
});

test('the pending piece editor and story editor have one h1',async()=>{
  const {call,sqlite,member,admin}=await setup();
  assert.equal((await call('/lsd/contribute',member,{title:'A piece',body:'Words.'})).status,303);
  const {id}=sqlite.prepare('SELECT id FROM literary_submissions').get();
  const pending=await body(await call('/lsd/review?entry='+id,admin));
  oneH1(pending,'pending editor');
  assert.match(pending,/href="\/lsd" aria-current="page"/);
  const published=await call('/lsd/review',admin,{action:'publish-offline',author:'2',title:'Another',body:'More words.'});
  assert.equal(published.status,303);
  const story=await body(await call(published.headers.get('Location')+'/edit',admin));
  oneH1(story,'story editor');
  assert.match(story,/href="\/lsd" aria-current="page"/);
});

test('signed-out shared-layout pages have the skip link too',async()=>{
  const {call}=await setup();
  const html=await body(await call('/verify'));
  skipLink(html,'/verify');
  oneH1(html,'/verify');
});

test('skip link is hidden until focused, above the header, and main draws no outline',()=>{
  const rule=siteCSS.match(/\.skip-link\{([^}]*)\}/)[1];
  assert.match(rule,/position:fixed/);
  assert.match(rule,/z-index:100\b/);
  assert.match(rule,/min-height:44px/);
  assert.match(rule,/transform:translateY\(-200%\)/);
  assert.match(rule,/background:var\(--paper\)/);
  assert.match(rule,/color:var\(--ink\)/);
  assert.match(siteCSS,/\.skip-link:focus\{transform:none/);
  assert.match(siteCSS,/main:focus\{outline:none\}/);
  assert.match(siteCSS,/\.member-site #main\{scroll-margin-top:calc\(var\(--mast-height\) \+ 4px\)\}/);
  assert.match(siteCSS,/\.visually-hidden\{position:absolute;width:1px;height:1px;[^}]*clip-path:inset\(50%\)/);
});
