import test from 'node:test';
import assert from 'node:assert/strict';
import { body, fixture } from './fixture.mjs';
import { VIDEO_PART, cleanVideos } from '../memory-video.mjs';
import { videoScript } from '../video-client.mjs';
import { socialScript } from '../social.mjs';
import { frameTimes, handleQueue, photosOfYou, scanVideo, sweep, vectorBytes } from '../faces.mjs';
import { photoMembership } from '../galaxy.mjs';

const client = new Function(videoScript + ';return {withoutLocation,sendVideo};')();
const ID = '11111111-1111-4111-8111-111111111111', POST = '22222222-2222-4222-8222-222222222222';
const VIDEO = '/compose/video';

// R2 with byte ranges and multipart uploads.
function bucket(env, objects) {
  const uploads = new Map();
  const get = env.MEDIA.get;
  const upload = (key, uploadId) => ({uploadId,
    async uploadPart(n, bytes) { uploads.get(uploadId).set(n, bytes); return {etag: 'e' + n}; },
    async complete(parts) {
      if (!uploads.has(uploadId)) throw new Error('no such upload');
      objects.set(key, Buffer.concat(parts.map(p => uploads.get(uploadId).get(p.partNumber)))); uploads.delete(uploadId);
    },
    async abort() { uploads.delete(uploadId); }});
  Object.assign(env.MEDIA, {
    createMultipartUpload: async key => { const id = 'u' + uploads.size + key; uploads.set(id, new Map()); return upload(key, id); },
    resumeMultipartUpload: upload,
    head: async key => objects.has(key) ? {size: objects.get(key).length} : null,
    get: async (key, options) => options?.range && objects.has(key)
      ? {body: objects.get(key).subarray(options.range.offset, options.range.offset + options.range.length)} : get(key, options),
  });
  return uploads;
}

function sampleVideo(size) {
  const bytes = new Uint8Array(size).map((_, i) => i % 251);
  bytes.set([0, 0, 0, 24, ...Buffer.from('ftypisom')]);
  return bytes;
}

async function setup() {
  const f = fixture();
  const uploads = bucket(f.env, f.objects);
  const mine = await f.session(2, 'abc2'), other = await f.session(1, 'abc1');
  const raw = async (path, cookie, bytes) => (await import('../worker.mjs')).default.fetch(new Request('https://test.example' + path,
    {method: 'POST', body: bytes, headers: {Cookie: cookie, Origin: 'https://test.example'}}), f.env);
  const share = async (bytes, id = ID, post = POST) => {
    await client.sendVideo({id, file: new Blob([bytes])}, async (url, {body: sent}) => {
      const r = sent instanceof FormData ? await f.call(url, mine, sent) : await raw(url, mine, sent);
      if (!r.ok) throw new Error(await r.text());
      return r.json();
    }, () => {});
    const r = await f.call('/compose', mine, {id: post, body: '', videoId: id});
    assert.equal(r.status, 303, await r.text());
  };
  return {...f, uploads, mine, other, raw, share};
}

test('a video is sent in parts, published as a memory and played back unchanged', async () => {
  const {sqlite, call, mine, other, share} = await setup();
  const bytes = sampleVideo(VIDEO_PART * 2 + 77);
  await share(bytes);
  assert.equal(sqlite.prepare('SELECT body FROM posts WHERE id=?').get(POST).body, 'Shared a video.');
  const played = await call('/media/video/' + POST, other);
  assert.deepEqual(Buffer.from(await played.arrayBuffer()), Buffer.from(bytes));
  const detail = await body(await call('/posts/' + POST, other));
  assert.match(detail, /data-photo-scope="video\/22222222[^"]*" id="photo-video-22222222/);
  assert.doesNotMatch(detail, /Shared a video\.|poster=/);
  // Used once: it cannot be attached to a second memory.
  assert.equal((await call('/compose', mine, {id: ID, body: 'again', videoId: ID})).status, 400);
});

test('an upload carries on after a break, and a lost finish answer is harmless', async () => {
  const {call, mine, other, raw, objects} = await setup();
  const bytes = sampleVideo(VIDEO_PART + 10);
  const start = async () => (await call(VIDEO, mine, {id: ID, size: bytes.length})).json();
  assert.deepEqual(await start(), {partSize: VIDEO_PART, parts: [], ready: false});
  assert.equal((await raw(`${VIDEO}/part?id=${ID}&part=1`, mine, bytes.slice(0, VIDEO_PART))).status, 200);
  assert.deepEqual((await start()).parts, [1]);
  assert.equal((await call(VIDEO + '/finish', mine, {id: ID})).status, 409);
  assert.equal((await call('/compose', mine, {id: POST, body: '', videoId: ID})).status, 400);
  assert.equal((await raw(`${VIDEO}/part?id=${ID}&part=2`, mine, bytes.slice(0, 3))).status, 400);
  assert.equal((await raw(`${VIDEO}/part?id=${ID}&part=2`, other, bytes.slice(VIDEO_PART))).status, 404);
  assert.equal((await raw(`${VIDEO}/part?id=${ID}&part=2`, mine, bytes.slice(VIDEO_PART))).status, 200);
  assert.equal((await call(VIDEO + '/finish', mine, {id: ID})).status, 200);
  assert.equal((await call(VIDEO + '/finish', mine, {id: ID})).status, 200);
  assert.equal([...objects.keys()].filter(key => key.startsWith('videos/')).length, 1);
  assert.equal((await start()).ready, true);
});

test('files that are not videos and files that are too large are refused', async () => {
  const {call, mine, raw} = await setup();
  assert.equal((await call(VIDEO, mine, {id: ID, size: 50 * 1024 ** 2 + 1})).status, 400);
  await call(VIDEO, mine, {id: ID, size: 100});
  assert.equal((await raw(`${VIDEO}/part?id=${ID}&part=1`, mine, new Uint8Array(100))).status, 400);
  assert.equal((await call(VIDEO, null, {id: ID, size: 100})).status, 303);
});

test('videos never published are deleted after a week; published ones stay', async () => {
  const {sqlite, env, objects, uploads, call, mine, share} = await setup();
  await share(sampleVideo(100));
  const left = '33333333-3333-4333-8333-333333333333';
  await call(VIDEO, mine, {id: left, size: 100});
  assert.equal(await cleanVideos(env), 0);
  sqlite.exec('UPDATE video_uploads SET created=1');
  assert.equal(await cleanVideos(env), 1);
  assert.equal(uploads.size, 0);
  assert.deepEqual(sqlite.prepare('SELECT id FROM video_uploads').all().map(r => r.id), [ID]);
  assert.equal([...objects.keys()].filter(key => key.startsWith('videos/')).length, 1);
});

test('before migration 0045 the site works and uploads say so', async () => {
  const {call, session} = fixture({skip: ['0045_video_uploads.sql']});
  const me = await session(2, 'abc2');
  await body(await call('/memories', me));
  assert.equal((await call(VIDEO, me, {id: ID, size: 100})).status, 503);
});

test('frame times: every 5 seconds under a minute, otherwise 10 across the video', () => {
  assert.deepEqual(frameTimes(3), [2.5]);
  assert.deepEqual(frameTimes(2), [1]);
  assert.deepEqual(frameTimes(20), [2.5, 7.5, 12.5, 17.5]);
  assert.equal(frameTimes(59.9).length, 12);
  assert.deepEqual(frameTimes(60), [3, 9, 15, 21, 27, 33, 39, 45, 51, 57]);
  assert.equal(frameTimes(3600).length, 10);
});

const unit = i => { const a = new Float32Array(512); a[i] = 1; return a; };
const face = i => ({box: [0, 0, 90, 90], score: 0.9, size: 90, embedding: Buffer.from(vectorBytes(unit(i))).toString('base64')});

// A face service that sees the given faces in each frame.
function service(env, frames, {duration = frames.length * 5, sent = []} = {}) {
  const asked = [];
  env.FACE_TAGGING = 'on';
  env.FACES = {idFromName: name => name, get: () => ({async fetch(url, init) {
    const u = new URL(url);
    if (u.pathname === '/video') { sent.push(Buffer.from(init.body)); return Response.json({}); }
    if (u.pathname === '/video/info') return duration ? Response.json({duration}) : new Response('{}', {status: 400});
    if (u.pathname === '/video/done') return Response.json({});
    asked.push(Number(u.searchParams.get('time')));
    return Response.json({model: 'm', width: 1600, height: 900, faces: frames[asked.length - 1].map(face), image: Buffer.from('still ' + asked.length).toString('base64')});
  }})};
  return {asked, sent};
}
const know = (sqlite, member) => {
  sqlite.prepare("INSERT INTO profile_fields VALUES(?,'portraitObject','p.jpg')").run(member);
  sqlite.prepare("INSERT INTO face_refs VALUES(?,'portrait','p.jpg',?,'m')").run(member, vectorBytes(unit(member)));
};

test('people seen in any frame are tagged once on the video, and found everywhere photos are', async () => {
  const {sqlite, env, objects, call, mine, other, share} = await setup();
  const bytes = sampleVideo(9 * 1024 * 1024);
  await share(bytes);
  know(sqlite, 1); know(sqlite, 2);
  const {asked, sent} = service(env, [[1], [1, 2, 40], [2]]);
  const media = 'video/' + POST;
  const jobs = [];
  env.FACE_JOBS = {sendBatch: async list => jobs.push(...list), send: async () => {}};
  await sweep(env);
  assert.deepEqual(jobs.filter(j => j.body.type === 'media' && j.body.media === media).map(j => j.body.post), [POST]);
  let acked = 0;
  await handleQueue({messages: [{body: {type: 'media', post: POST, media}, attempts: 1, ack: () => acked++, retry: () => assert.fail('retried')}]}, env);
  assert.equal(acked, 1);
  assert.deepEqual(asked, [2.5, 7.5, 12.5]);
  assert.deepEqual(Buffer.concat(sent), Buffer.from(bytes));
  assert.deepEqual(sqlite.prepare("SELECT target,origin FROM photo_tags WHERE media=? ORDER BY target").all(media).map(r => ({...r})),
    [{target: '1', origin: 'auto'}, {target: '2', origin: 'auto'}]);
  assert.equal(sqlite.prepare('SELECT faces FROM face_scans WHERE media=?').get(media).faces, 5);
  // The still is the frame with the most faces.
  const still = await call(`/media/video/${POST}?w=480`, other);
  assert.equal(await still.text(), 'still 2');
  const detail = await body(await call('/posts/' + POST, other));
  assert.match(detail, /poster="\/media\/video\/[^"]+\?w=768"/);
  assert.match(detail, /@Test Admin[\s\S]*found in this video automatically[\s\S]*name="next" value="\/posts\/22222222[^"]*#photo-video-22222222[\s\S]*Not me/);
  assert.match(await body(await call('/memories', mine)), /data-single-photo="video\/[^"]+"[\s\S]*@Test Admin/);
  assert.match(await body(await call('/people/1', mine)), new RegExp(`data-post="${POST}"`));
  assert.deepEqual((await photosOfYou(env.DB, 1)).map(p => p.media), [media]);
  assert.deepEqual((await photoMembership(env.DB)).filter(m => m.media === media).map(m => m.member), [1, 2]);
  // Not me sticks, also after another scan.
  assert.equal((await call('/faces/not-me', other, {media})).status, 303);
  service(env, [[1], [1], [1]]);
  await scanVideo(env, POST, media);
  assert.deepEqual(sqlite.prepare('SELECT target FROM photo_tags WHERE media=?').all(media).map(r => r.target), []);
});

test('tags can be added to and removed from a video by hand', async () => {
  const {sqlite, env, call, mine, share} = await setup();
  await share(sampleVideo(100));
  const photo = 'video/' + POST;
  assert.equal((await call('/posts/' + POST, mine, {action: 'tag-add', photo, tag: 'person:1'})).status, 303);
  assert.equal(sqlite.prepare('SELECT target FROM photo_tags WHERE media=?').get(photo).target, '1');
  const placeholder = await call(`/media/${photo}?w=256`, mine);
  assert.equal(placeholder.headers.get('content-type'), 'image/svg+xml');
  assert.equal((await call('/posts/' + POST, mine, {action: 'tag-correct', photo, tag: '1'})).status, 303);
  assert.equal(sqlite.prepare('SELECT count(*) n FROM photo_tags WHERE media=?').get(photo).n, 0);
  assert.equal((await call('/posts/' + POST, mine, {action: 'tag-add', photo: 'video/other', tag: 'person:1'})).status, 404);
  sqlite.prepare('UPDATE posts SET hidden=1').run();
  assert.equal((await call(`/media/${photo}?w=256`, mine)).status, 404);
});

test('a video nobody can read is skipped, and a restarted container means another try', async () => {
  const {sqlite, env, share} = await setup();
  await share(sampleVideo(100));
  const media = 'video/' + POST, message = {body: {type: 'media', post: POST, media}, attempts: 1, ack() { this.done = 'ack'; }, retry() { this.done = 'retry'; }};
  service(env, [], {duration: 0});
  await handleQueue({messages: [message]}, env);
  assert.equal(message.done, 'ack');
  assert.equal(sqlite.prepare('SELECT status FROM face_scans WHERE media=?').get(media).status, 'skipped');
  sqlite.exec('DELETE FROM face_scans');
  env.FACES = {idFromName: n => n, get: () => ({fetch: async () => new Response('{}', {status: 409})})};
  await handleQueue({messages: [message]}, env);
  assert.equal(message.done, 'retry');
});

const box = (type, ...inside) => { const data = Buffer.concat(inside.map(x => Buffer.from(x))), head = Buffer.alloc(8); head.writeUInt32BE(data.length + 8); head.write(type, 4, 'latin1'); return Buffer.concat([head, data]); };
test('the place a video was filmed is blanked before upload, without moving anything else', async () => {
  const place = '+12.9716+077.5946/';
  const file = Buffer.concat([box('ftyp', 'qt  0000'), box('mdat', 'pictures ' + place),
    box('moov', box('mvhd', 'header'), box('trak', box('tkhd', 'turned'), box('udta', place)), box('udta', place), box('meta', place))]);
  const clean = Buffer.from(await (await client.withoutLocation(new Blob([file]))).arrayBuffer());
  assert.equal(clean.length, file.length);
  assert.equal(clean.toString('latin1').split(place).length, 2);   // only the picture data still has those bytes
  for (const kept of ['mvhdheader', 'tkhdturned', 'mdatpictures']) assert.equal(clean.indexOf(kept), file.indexOf(kept));
  const plain = new Blob([box('ftyp', 'isom'), box('mdat', 'x')]);
  assert.equal(await client.withoutLocation(plain), plain);
});

test('the site script still parses with the video code in it', () => { new Function(socialScript); });
