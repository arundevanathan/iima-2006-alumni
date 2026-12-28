// One picker for photos and videos, and up to 10 videos in a memory (docs/operations.md, "Videos").
import test from 'node:test';
import assert from 'node:assert/strict';
import { body, fixture } from './fixture.mjs';
import { videoScript, VIDEO_LIMIT_MB, VIDEOS_PER_MEMORY } from '../video-client.mjs';
import { photoScript } from '../photo-client.mjs';
import { VIDEO_MAX, memoryVideos } from '../memory-video.mjs';
import { profileMemoryRows } from '../views.mjs';
import { faceAdminData, scanVideo, sweep, vectorBytes } from '../faces.mjs';
import { galleryParts } from '../gallery-download.mjs';

const client = new Function(videoScript + photoScript + ';return {sortMedia,offerAllPhotos};')();
const uuid = () => crypto.randomUUID(), POST = uuid();
const ftyp = [0, 0, 0, 24, ...Buffer.from('ftypisom')];
const file = (name, bytes = ftyp, size, type = '') => {
  const f = new File([Uint8Array.from(bytes)], name, {type});
  if (size) Object.defineProperty(f, 'size', {value: size});
  return f;
};
const names = list => list.map(f => f.name);

async function setup(options) {
  const f = fixture(options), {sqlite, env, objects} = f;
  const get = env.MEDIA.get;
  env.MEDIA.get = async (key, o) => o?.range && objects.has(key)
    ? {body: objects.get(key).subarray(o.range.offset, o.range.offset + o.range.length)} : get(key, o);
  const mine = await f.session(2, 'abc2'), other = await f.session(1, 'abc1');
  // An upload that has finished, without sending its parts.
  const upload = (n, {owner = 2, ready = 1, digest} = {}) => {
    const id = uuid(), key = 'videos/' + id;
    objects.set(key, Buffer.from('video ' + n));
    sqlite.prepare('INSERT INTO video_uploads(id,owner,object_key,upload_id,byte_length,ready,created) VALUES(?,?,?,?,?,?,?)').run(id, owner, key, 'u', ('video ' + n).length, ready, Date.now());
    if (digest !== null) sqlite.prepare('INSERT INTO media_digests VALUES(?,?)').run(key, digest || 'digest ' + n);
    return id;
  };
  const publish = async (videos, {id = POST, cookie = mine, ...fields} = {}) => {
    const form = new FormData();
    form.set('id', id); form.set('body', '');
    for (const [k, v] of Object.entries(fields)) form.set(k, v);
    for (const video of videos) form.append('videoId', video);
    const r = await f.call('/compose', cookie, form);
    return {status: r.status, text: await r.text()};
  };
  const inPost = async post => (await env.DB.prepare(`SELECT id FROM ${await memoryVideos(env.DB)} WHERE post=? ORDER BY position`).bind(post).all()).results.map(r => r.id);
  return {...f, mine, other, upload, publish, inPost};
}

test('what is chosen is split into photos and videos, and videos over the limits are named', async () => {
  const MB = 1024 * 1024;
  const {photos, videos, problems} = await client.sortMedia([
    file('a.jpg', [255, 216, 255]), file('fits.mov', ftyp, 50 * MB), file('big.mov', ftyp, 50 * MB + 1),
    file('b.heic', [0, 0, 0, 24, ...Buffer.from('ftypheic')]), file('screen.webm', [1, 2], 9, 'video/webm'),
    file('huge.webm', [1, 2], 90 * MB, 'video/webm'), file('old.mov', [0, 0, 0, 8, ...Buffer.from('wide')])], 0);
  assert.deepEqual(names(photos), ['a.jpg', 'b.heic']);
  assert.deepEqual(names(videos), ['fits.mov', 'old.mov']);
  assert.deepEqual(problems, ['big.mov and huge.webm are over 50 MB, so they were not added.', 'screen.webm is not an MP4 or MOV video, so it was not added.']);
});

test('ten videos fit in a memory, counting those chosen before; a rejected one takes no place', async () => {
  const clips = n => Array.from({length: n}, (_, i) => file((i + 1) + '.mp4'));
  assert.equal((await client.sortMedia(clips(10), 0)).videos.length, 10);
  const eleven = await client.sortMedia([file('big.mp4', ftyp, VIDEO_MAX + 1), ...clips(11)], 0);
  assert.deepEqual(names(eleven.videos), names(clips(10)));
  assert.deepEqual(eleven.problems, ['big.mp4 is over 50 MB, so it was not added.', '11.mp4 was not added: a memory can hold up to 10 videos.']);
  const more = await client.sortMedia(clips(8), 8);
  assert.equal(more.videos.length, 2);
  assert.deepEqual(more.problems, ['3.mp4, 4.mp4, 5.mp4 and 3 more were not added: a memory can hold up to 10 videos.']);
});

test('one picker takes photos and videos; the album editor takes photos only', async () => {
  const {call, mine, sqlite} = await setup();
  const page = await body(await call('/compose', mine));
  const pickers = page.match(/<input type="file"[^>]*>/g);
  assert.equal(pickers.length, 1);
  assert.match(pickers[0], /accept="image\/jpeg,image\/png,video\/mp4,video\/quicktime[^"]*" multiple/);
  assert.match(page, /Up to 300 photos and 10 videos \(MP4 or MOV, up to 50 MB each\)\./);
  sqlite.prepare("INSERT INTO posts(id,author,body,created) VALUES('p',2,'x',1)").run();
  sqlite.prepare("INSERT INTO uploads VALUES('u',2,'k','image/jpeg','d','','p',1)").run();
  const editor = await body(await call('/posts/p/album', mine));
  assert.match(editor, /Add photos/);
  assert.doesNotMatch(editor, /accept="[^"]*video|10 videos/);
});

test('the picker offers every photo format and keeps the videos', () => {
  const accept = 'image/jpeg,image/png,video/mp4,.mov', input = {accept};
  Object.defineProperty(globalThis, 'navigator', {value: {userAgent: 'Android'}, configurable: true});
  client.offerAllPhotos({querySelectorAll: () => [input]});
  assert.match(input.accept, /^image\/\*,\.heic.*,video\/mp4,\.mov$/);
});

test('several videos are published in order, shown on one page and played one by one', async () => {
  const s = await setup();
  const ids = Array.from({length: VIDEOS_PER_MEMORY}, (_, i) => s.upload(i));
  assert.equal((await s.publish(ids)).status, 303);
  assert.deepEqual(await s.inPost(POST), [POST, ...ids.slice(1)]);
  assert.equal(s.sqlite.prepare('SELECT count(*) n FROM video_uploads WHERE post=?').get(POST).n, 10);
  const detail = await body(await s.call('/posts/' + POST, s.other));
  assert.deepEqual([...detail.matchAll(/<video[^>]* src="\/media\/video\/([^"]+)"/g)].map(m => m[1]), [POST, ...ids.slice(1)]);
  assert.match(detail, /Video 10 of 10/);
  assert.equal(await (await s.call('/media/video/' + ids[3], s.other)).text(), 'video 3');
  const feed = await body(await s.call('/memories', s.other));
  assert.equal(feed.match(/<video/g).length, 1);
  assert.match(feed, /Open memory · 10 videos/);
  assert.doesNotMatch(feed, /data-single-photo="video/);
  s.sqlite.exec('UPDATE posts SET hidden=1');
  assert.equal((await s.call('/media/video/' + ids[3], s.other)).status, 404);
  assert.equal((await s.call('/media/video/' + ids[3] + '?w=480', s.other)).status, 404);
});

test('the server refuses an eleventh video, a repeated, unfinished or borrowed one, and more than 50 MB', async () => {
  const s = await setup();
  const ids = Array.from({length: 11}, (_, i) => s.upload(i));
  for (const list of [ids, [ids[0], ids[0]], [ids[0], s.upload('x', {ready: 0})], [ids[0], s.upload('y', {owner: 1})]])
    assert.equal((await s.publish(list)).status, 400);
  assert.equal(s.sqlite.prepare('SELECT count(*) n FROM posts WHERE id=?').get(POST).n, 0);
  s.env.MEDIA.createMultipartUpload = async () => ({uploadId: 'u'});
  assert.equal(VIDEO_MAX, VIDEO_LIMIT_MB * 1024 * 1024);
  assert.equal((await s.call('/compose/video', s.mine, {id: uuid(), size: VIDEO_MAX})).status, 200);
  const over = await s.call('/compose/video', s.mine, {id: uuid(), size: VIDEO_MAX + 1});
  assert.equal(over.status, 400);
  assert.match(await over.text(), /50 MB or smaller/);
});

test('videos already on the site, and the same file twice, are left out; the rest are published', async () => {
  const s = await setup(), first = uuid();
  await s.publish([s.upload('a'), s.upload('b')], {id: first, cookie: s.mine});
  // b is another memory's second video; c comes twice.
  const again = s.upload('b2', {digest: 'digest b'}), c = s.upload('c'), twin = s.upload('c2', {digest: 'digest c'}), d = s.upload('d');
  assert.equal((await s.publish([again, c, twin, d])).status, 303);
  assert.deepEqual(await s.inPost(POST), [POST, d]);
  assert.equal(s.sqlite.prepare('SELECT object_key FROM memory_videos WHERE post=?').get(POST).object_key, 'videos/' + c);
  for (const gone of [again, twin]) assert.equal(s.objects.has('videos/' + gone), false);
  const none = uuid();
  assert.equal((await s.publish([s.upload('d2', {digest: 'digest d'})], {id: none})).status, 303);
  assert.equal(s.sqlite.prepare('SELECT count(*) n FROM posts WHERE id=?').get(none).n, 0);
});

const unit = i => { const a = new Float32Array(512); a[i] = 1; return a; };
test('each video is scanned, tagged, refused and downloaded on its own', async () => {
  const s = await setup(), {env, sqlite} = s;
  const ids = [s.upload(0), s.upload(1), s.upload(2)];
  await s.publish(ids);
  const second = 'video/' + ids[1];
  sqlite.prepare("INSERT INTO profile_fields VALUES(1,'portraitObject','p.jpg')").run();
  sqlite.prepare("INSERT INTO face_refs VALUES(1,'portrait','p.jpg',?,'m')").run(vectorBytes(unit(1)));
  const jobs = [], asked = new Set();
  env.FACE_TAGGING = 'on';
  env.FACE_JOBS = {sendBatch: async list => jobs.push(...list), send: async () => {}};
  env.FACES = {idFromName: n => n, get: () => ({async fetch(url) {
    const u = new URL(url); asked.add(u.searchParams.get('id'));
    if (u.pathname === '/video/info') return Response.json({duration: 5});
    if (u.pathname !== '/video/frame') return Response.json({});
    return Response.json({model: 'm', width: 9, height: 9, image: Buffer.from('still').toString('base64'),
      faces: [{box: [0, 0, 90, 90], score: 0.9, size: 90, embedding: Buffer.from(vectorBytes(unit(1))).toString('base64')}]});
  }})};
  await sweep(env);
  assert.deepEqual(jobs.filter(j => j.body.media?.startsWith('video/')).map(j => j.body.media).sort(), ['video/' + POST, second, 'video/' + ids[2]].sort());
  assert.ok((await faceAdminData(env)).counts.photos >= 3);
  await scanVideo(env, POST, second);
  assert.deepEqual([...asked], [ids[1]]);
  assert.deepEqual(sqlite.prepare('SELECT media,target FROM photo_tags').all().map(r => ({...r})), [{media: second, target: '1'}]);
  assert.equal(await (await s.call(`/media/${second}?w=480`, s.mine)).text(), 'still');
  assert.equal((await s.call(`/media/video/${POST}?w=480`, s.mine)).headers.get('content-type'), 'image/svg+xml');
  const detail = await body(await s.call('/posts/' + POST, s.other));
  assert.equal(detail.match(/found in this video automatically/g).length, 1);
  assert.match(detail, new RegExp(`name="media" value="${second}"`));
  assert.match(await body(await s.call('/people/1', s.mine)), new RegExp(`<video[^>]* src="/media/${second}"`));
  assert.deepEqual((await galleryParts(env.DB, [{media: second}])).map(p => p.videos), [1]);
  assert.equal((await s.call('/faces/not-me', s.other, {media: second})).status, 303);
  assert.equal(sqlite.prepare('SELECT count(*) n FROM photo_tags').get().n, 0);
  // By hand, with a notification that shows that video.
  assert.equal((await s.call('/posts/' + POST, s.mine, {action: 'tag-add', photo: 'video/' + ids[2], tag: 'person:1'})).status, 303);
  assert.match(await body(await s.call('/notifications', s.other)), new RegExp(`src="/media/video/${ids[2]}\\?w=256"`));
  assert.equal((await s.call('/posts/' + POST, s.mine, {action: 'tag-add', photo: 'video/' + ids[0], tag: 'person:1'})).status, 404);
});

test('a profile card opens with the video the person is in', () => {
  const post = {id: 'p', author: 9, videos: JSON.stringify([{id: 'p'}, {id: 'v2'}]), collage_photos: '[]',
    profile_photo_links: JSON.stringify([{kind: 'person', href: '/people/1', media: 'video/v2'}])};
  assert.deepEqual(JSON.parse(profileMemoryRows([post], 1)[0].videos).map(v => v.id), ['v2', 'p']);
  assert.deepEqual(profileMemoryRows([post], 3), []);
});

test('before migration 0048 one video still works and several are refused', async () => {
  const s = await setup({skip: ['0048_more_memory_videos.sql']}), a = s.upload('a'), b = s.upload('b');
  const two = await s.publish([a, b]);
  assert.equal(two.status, 400);
  assert.match(two.text, /Only one video/);
  assert.equal((await s.publish([a])).status, 303);
  await body(await s.call('/posts/' + POST, s.mine));
});
