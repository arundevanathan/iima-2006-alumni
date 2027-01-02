// "Share a memory": an empty post is caught on the device, before anything is sent.
import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { body, fixture } from './fixture.mjs';
import { composeScript, socialScript } from '../social.mjs';

const emptyPost = () => new Function(composeScript + ';return emptyPost;')();
const draftOf = (photos = 0, videos = 0) => ({photos: Array(photos).fill({}), videos: Array(videos).fill({})});
const MESSAGE = 'Write something or add a photo first.';

test('a post is empty without photos, videos or text', () => {
  assert.equal(emptyPost()(draftOf(), ''), true);
  assert.equal(emptyPost()(draftOf(), ' \n\t '), true);
  assert.equal(emptyPost()(draftOf(), 'Hello'), false);
  assert.equal(emptyPost()(draftOf(1), ''), false);
  assert.equal(emptyPost()(draftOf(0, 1), ''), false);
});

// Runs the site's own compose submit handler against a stand-in form.
function submit({text = '', title = '', photos = 0, videos = 0, edit = false, ...state} = {}) {
  const start = socialScript.indexOf(`    if(form.matches('[data-compose]')){`), end = socialScript.indexOf(`    if(form.matches('[data-profile-form]'))`, start);
  assert.ok(start > 0 && end > start);
  const seen = {requests: [], redraws: 0, persists: 0, focused: 0};
  const draft = {...draftOf(photos, videos), ...state};
  const status = {textContent: ''}, button = {disabled: false};
  const form = {dataset: {}, action: '/compose', matches: () => true, hasAttribute: name => edit && name === 'data-album-edit',
    elements: {id: {value: 'x'}, body: {value: text, focus: () => seen.focused++}, title: {value: title}},
    querySelector: s => s.startsWith('button') ? button : status, querySelectorAll: () => []};
  const context = {drafts: new Map([[form, draft]]), FormData: class { set() {} append() {} get() { return text; } },
    request: async path => { seen.requests.push(path); throw new Error('Offline.'); },
    persistDraft: async () => { seen.persists++; }, redrawPhotos: () => seen.redraws++};
  const run = runInNewContext(composeScript + ';(async(form,event)=>{' + socialScript.slice(start, end) + '})', context);
  return run(form, {preventDefault() {}}).then(() => ({...seen, draft, form, status: status.textContent, disabled: button.disabled}));
}

test('publishing an empty memory says what is missing and sends nothing', async () => {
  for (const empty of [{}, {text: '  \n'}, {title: 'Only a title'}, {edit: true}]) {
    const r = await submit(empty);
    assert.equal(r.status, MESSAGE);
    assert.deepEqual(r.requests, []);
    assert.equal(r.focused, 1);
    assert.equal(r.form.dataset.saving, undefined);
    assert.equal(r.disabled, false);
    assert.equal(r.draft.publishFailed, undefined);
    assert.equal(r.redraws + r.persists, 0);
  }
});

test('emptying a form after a failure removes the retry button', async () => {
  const r = await submit({publishFailed: true});
  assert.equal(r.status, MESSAGE);
  assert.equal(r.draft.publishFailed, false);
  assert.equal(r.redraws, 1);
});

test('text, a photo, a video or an already published album go on to the server check', async () => {
  for (const filled of [{text: 'Hello'}, {photos: 1}, {videos: 1}, {publishedUrl: '/posts/p'}]) {
    const r = await submit(filled);
    assert.deepEqual(r.requests, ['/compose/check']);
    assert.notEqual(r.status, MESSAGE);
    assert.equal(r.draft.publishFailed, true);
  }
});

test('the remove-selected button starts hidden and shows only when there are photos', async () => {
  const f = fixture(), cookie = await f.session(2, 'abc2');
  const page = await body(await f.call('/compose', cookie));
  assert.match(page, /<button type="button" data-remove-selected hidden>Remove selected photos<\/button>/);
  assert.match(page, /\/social\.js\?v=33"/);
  assert.match(socialScript, /form\.querySelector\('\[data-remove-selected\]'\)\.hidden=!photos\.length;/);
});

test('the served script carries the new message', async () => {
  const f = fixture(), cookie = await f.session(2, 'abc2');
  const script = await body(await f.call('/social.js', cookie));
  assert.ok(script.includes(MESSAGE));
  assert.ok(script.includes('const emptyPost = '));
  new Function(script);
});

test('the server still refuses an empty post', async () => {
  const f = fixture(), cookie = await f.session(2, 'abc2');
  const form = new FormData();
  form.set('id', crypto.randomUUID()); form.set('body', '   '); form.set('title', 'Only a title');
  const response = await f.call('/compose', cookie, form);
  assert.match(await response.text(), /Add a photo or video, or write a memory\./);
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM posts').get().n, 0);
});
