import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './fixture.mjs';

const HTML = {Accept:'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'};
const PLAIN = 'Page unavailable';
const TITLE = 'We couldn’t find that page';

async function setup() {
  const f = fixture();
  const member = await f.session(2,'aaaa-bbbb');
  const get = (path, cookie=member, headers={...HTML}) => f.call(path,cookie,undefined,{...headers});
  return {...f, member, get};
}
const main = html => html.slice(html.indexOf('<main'), html.indexOf('</main>'));
async function plain(response, label) {
  assert.equal(response.status,404,label);
  assert.equal(await response.text(),PLAIN,label);
}

test('a wrong address opened in a browser gets a full page with a way back', async () => {
  const {get} = await setup();
  const response = await get('/no-such-page');
  assert.equal(response.status,404);
  assert.match(response.headers.get('Content-Type'),/text\/html/);
  assert.equal(response.headers.get('Cache-Control'),'private, no-store');
  assert.equal(response.headers.get('X-Content-Type-Options'),'nosniff');
  assert.equal(response.headers.get('Referrer-Policy'),'strict-origin');
  assert.match(response.headers.get('Content-Security-Policy'),/default-src 'none'/);
  const html = await response.text();
  assert.ok(html.includes('<h1>'+TITLE+'</h1>'));
  assert.ok(main(html).includes('The link may be old, or the page may have moved.'));
  assert.ok(main(html).includes('href="/"'));
  assert.ok(main(html).includes('href="/memories"'));
  assert.ok(html.includes('app-bottom-nav'),'member menu');
  assert.ok(!html.includes('aria-current'),'no menu item highlighted');
  assert.ok(!html.includes('no-such-page'),'path not echoed');
});

test('the menu shows the unread count', async () => {
  const {get,sqlite} = await setup();
  sqlite.exec("INSERT INTO notifications(recipient,kind,event_key) VALUES(2,'catchup_request','e1')");
  assert.match(await (await get('/no-such-page')).text(),/Notifications \(1 unread\)/);
});

test('missing, forbidden, hidden and gated pages are byte-identical for one viewer', async () => {
  const {get,sqlite} = await setup();
  sqlite.exec("INSERT INTO topics(id,title,kind,hidden) VALUES('secret-topic','Secret','place',1)");
  sqlite.exec("INSERT INTO posts(id,author,body,created,hidden) VALUES('hidden-post',1,'gone',1,1)");
  // A made-up address first, then everything this member may not open.
  const paths = ['/no-such-page','/admin','/admin?view=tools','/admin/faces','/admin/analytics','/admin/export',
    '/admin/galaxy.csv','/admin/crowd-photo/x','/admin/image-orientation','/admin/memory-walls','/admin/memory-walls/x.zip',
    '/admin/memory-wall-studio.js','/admin/reunion-performances','/admin/reunion-reminder','/fundraising/admin',
    '/reunion/review','/reunion/review/launch','/people/999999','/people/999999/transition',
    '/posts/hidden-post','/posts/no-post','/topics/secret-topic','/spotlight','/poty','/tnite','/tnite/organizer',
    '/tnite/studio','/lsd/desk','/galaxy','/no-such-page?from=%3Cscript%3E'];
  let first;
  for (const path of paths) {
    const response = await get(path);
    assert.equal(response.status,404,path);
    const seen = {headers:[...response.headers], body:await response.text()};
    if (!first) { first = seen; assert.ok(seen.body.includes(TITLE)); }
    else assert.deepEqual(seen,first,path);
  }
});

test('signed out is still sent to sign in', async () => {
  const {get} = await setup();
  const response = await get('/no-such-page',null);
  assert.equal(response.status,303);
  assert.equal(response.headers.get('Location'),'/signin?next=%2Fno-such-page');
});

test('unknown asset names stay plain, signed in or out, without a session lookup', async () => {
  const {get,member,env} = await setup();
  const prepare = env.DB.prepare;
  let lookups = 0;
  env.DB.prepare = query => { if (query.includes('FROM sessions')) lookups++; return prepare(query); };
  for (const cookie of [member,null])
    for (const path of ['/campus/no.webp','/fonts/no.woff2'])
      await plain(await get(path,cookie),path);
  assert.equal(lookups,0);
});

test('images, fetch calls and clients without Accept keep the short response', async () => {
  const {get} = await setup();
  for (const headers of [{Accept:'image/avif,image/webp,*/*'},{Accept:'application/json'},{Accept:'*/*'},{}])
    for (const path of ['/media/portrait/999999?w=256','/no-such-page','/campus/no.webp'])
      await plain(await get(path,undefined,headers),path+' '+headers.Accept);
});

test('POST and HEAD stay plain', async () => {
  const {call,member,env} = await setup();
  await plain(await call('/no-such-page',member,{a:'1'},{...HTML}),'POST');
  const worker = (await import('../worker.mjs')).default;
  const head = await worker.fetch(new Request('https://test.example/media/transition/999999',{method:'HEAD',headers:{Cookie:member,...HTML}}),env);
  assert.equal(head.status,404);
  assert.ok(!head.headers.get('Content-Type').includes('text/html'));
});

test('is not counted as a page view', async () => {
  const {get,sqlite} = await setup();
  await get('/no-such-page');
  await get('/posts/no-post');
  assert.equal(sqlite.prepare("SELECT count(*) AS n FROM site_events WHERE event='page_view'").get().n,0);
});

test('a failure while drawing the page falls back to the plain 404', async () => {
  const {get,env} = await setup();
  const prepare = env.DB.prepare;
  let failed = false;
  env.DB.prepare = query => {
    if (/^SELECT count\(.* AS total FROM notifications/.test(query)) return {bind:()=>({first:async()=>{ failed = true; throw new Error('forced'); }})};
    return prepare(query);
  };
  await plain(await get('/no-such-page'),'fallback');
  assert.ok(failed);
});

test('the light theme cookie applies', async () => {
  const {get,member} = await setup();
  assert.match(await (await get('/no-such-page',member+'; theme=light')).text(),/<html lang="en" data-theme="light"/);
});

test('a session due for renewal is not renewed by a 404', async () => {
  const {get,sqlite} = await setup();
  sqlite.prepare('UPDATE sessions SET expires=?').run(Date.parse('2026-12-29T00:00:00+05:30'));
  const response = await get('/no-such-page');
  assert.equal(response.headers.get('Set-Cookie'),null);
});

test('another module keeps its own 404', async () => {
  const {get} = await setup();
  await plain(await get('/time-capsule/no-such-page'),'capsule');
});
