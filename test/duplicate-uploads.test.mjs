// The same file shared twice is dropped without a word (docs/operations.md, "Duplicate uploads").
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { fixture } from './fixture.mjs';
import { jpegOrientation, pngOrientation, cleanPhoto } from '../image-orientation.mjs';
import { VIDEO_PART, memoryVideos } from '../memory-video.mjs';
import { videoScript } from '../video-client.mjs';
import { fillDigests, photoDigest } from '../duplicates.mjs';
import { socialScript } from '../social.mjs';

const client = new Function(videoScript + ';return {withoutLocation,sendVideo};')();
const uuid = () => crypto.randomUUID();
const jpeg = (n, orientation = 1) => Uint8Array.of(255, 216, ...(orientation === 1 ? [] : jpegOrientation(orientation)), 255, 218, 0, 2, n, 22, 255, 217);
// What a phone writes: the same picture with camera details that the site removes.
const withDetails = n => Uint8Array.of(255, 216, 255, 254, 0, 4, 65, 66, ...jpeg(n).subarray(2));
const sampleVideo = (size, n = 0) => { const b = new Uint8Array(size).map((_, i) => (i + n) % 251); b.set([0, 0, 0, 24, ...Buffer.from('ftypisom')]); return b; };

async function setup(options) {
  const f = fixture(options), {env, objects, sqlite, call} = f, parts = new Map();
  const upload = (key, uploadId) => ({uploadId,
    async uploadPart(n, bytes) { parts.get(uploadId).set(n, bytes); return {etag: 'e' + n}; },
    async complete(list) { objects.set(key, Buffer.concat(list.map(p => parts.get(uploadId).get(p.partNumber)))); parts.delete(uploadId); },
    async abort() { parts.delete(uploadId); }});
  const get = env.MEDIA.get;
  Object.assign(env.MEDIA, {
    head: async key => objects.has(key) ? {size: objects.get(key).length} : null,
    createMultipartUpload: async key => { const id = uuid(); parts.set(id, new Map()); return upload(key, id); },
    resumeMultipartUpload: upload,
    get: async (key, o) => o?.range && objects.has(key) ? {body: objects.get(key).subarray(o.range.offset, o.range.offset + o.range.length)} : get(key, o),
  });
  const mine = await f.session(2, 'abc2'), other = await f.session(1, 'abc1');
  const stage = async (bytes, cookie = mine, fields = {}) => {
    const id = uuid(), form = new FormData();
    form.set('photo', new File([bytes], 'p.jpg'));
    for (const [k, v] of Object.entries(fields)) form.set(k, v);
    const r = await call('/compose/photo?id=' + id, cookie, form);
    assert.equal(r.status, 200, await r.text());
    return id;
  };
  const stageVideo = async (bytes, cookie = mine) => {
    const id = uuid(), worker = (await import('../worker.mjs')).default;
    await client.sendVideo({id, file: new Blob([bytes])}, async (url, {body}) => {
      const r = await worker.fetch(new Request('https://test.example' + url, {method: 'POST', body, headers: {Cookie: cookie, Origin: 'https://test.example'}}), env);
      if (!r.ok) throw new Error(await r.text());
      return r.json();
    }, () => {});
    return id;
  };
  // Publishes the way the page does and returns {id, status, result}.
  const publish = async ({photos = [], cookie = mine, path = '/compose', ...fields}) => {
    const form = new FormData(), id = fields.id || uuid();
    form.set('id', id); form.set('body', '');
    for (const [k, v] of Object.entries(fields)) form.set(k, v);
    for (const photo of photos) form.append('photoId', photo);
    const r = await call(path, cookie, form, {Accept: 'application/json'});
    const text = await r.text();
    return {id, status: r.status, result: r.status === 200 ? JSON.parse(text) : text};
  };
  const share = async (bytes, cookie = mine, fields = {}) => publish({photos: [await stage(bytes, cookie)], cookie, ...fields});
  const count = (from) => sqlite.prepare('SELECT count(*) n FROM ' + from).get().n;
  const stored = prefix => [...objects.keys()].filter(key => key.includes(prefix)).length;
  const photosOf = post => sqlite.prepare('SELECT id FROM active_uploads WHERE post=? ORDER BY id').all(post).map(r => r.id);
  return {...f, mine, other, stage, stageVideo, publish, share, count, stored, photosOf};
}

test('a photo already on the site is dropped, whoever shares it, and the answer looks like any other', async () => {
  const s = await setup();
  await s.share(jpeg(1), s.other);
  const again = await s.share(withDetails(1), s.mine);
  assert.equal(again.status, 200);
  assert.deepEqual(again.result, {html: '', url: '/memories'});
  assert.equal(s.count('posts WHERE origin IS NULL'), 1);
  assert.equal(s.count('uploads'), 1);
  assert.equal(s.stored('social/'), 1);
  assert.equal((await s.share(jpeg(2))).result.url.startsWith('/posts/'), true);
});

test('stored sizes of a dropped photo go too', async () => {
  const s = await setup();
  await s.share(jpeg(1), s.other);
  const id = await s.stage(jpeg(1));
  const key = s.sqlite.prepare('SELECT object_key FROM uploads WHERE id=?').get(id).object_key;
  for (const prefix of ['variants/webp-v1/480/', 'variants/webp-v1-original/1200/']) s.objects.set(prefix + key, new Uint8Array(1));
  await s.publish({photos: [id]});
  assert.equal(s.stored(key), 0);
});

test('words written with a duplicate are kept as a memory', async () => {
  const s = await setup();
  await s.share(jpeg(1), s.other);
  const {id, result} = await s.share(jpeg(1), s.mine, {body: 'What a night'});
  assert.equal(result.url, '/posts/' + id);
  assert.equal(s.sqlite.prepare('SELECT body FROM posts WHERE id=?').get(id).body, 'What a night');
  assert.deepEqual(s.photosOf(id), []);
});

test('an album keeps its new photos, its title and a valid cover', async () => {
  const s = await setup();
  await s.share(jpeg(1), s.other);
  const [old, a, twin] = [await s.stage(jpeg(1)), await s.stage(jpeg(2)), await s.stage(jpeg(2))];
  const {id, status} = await s.publish({photos: [old, a, twin], title: 'Goa', cover: old});
  assert.equal(status, 200);
  assert.deepEqual(s.photosOf(id), [a]);
  const album = s.sqlite.prepare('SELECT title,cover,photo_order FROM memory_albums WHERE post=?').get(id);
  assert.deepEqual({...album}, {title: 'Goa', cover: a, photo_order: JSON.stringify([a])});
});

test('a photo that batchmates cannot see does not count', async () => {
  const s = await setup();
  const {id: hidden} = await s.share(jpeg(1), s.other);
  s.sqlite.prepare('UPDATE posts SET hidden=1 WHERE id=?').run(hidden);
  const {id: album} = await s.publish({photos: [await s.stage(jpeg(2)), await s.stage(jpeg(3))], title: 'T'});
  s.sqlite.prepare('INSERT INTO removed_album_photos SELECT id,1 FROM uploads WHERE post=? AND digest=(SELECT digest FROM uploads WHERE id=?)').run(album, s.photosOf(album)[0]);
  await s.stage(jpeg(4), s.other);   // still a draft
  const before = s.count('posts');
  await s.share(jpeg(1));
  await s.share(jpeg(4));
  assert.equal(s.count('posts'), before + 2);
  const removed = s.sqlite.prepare('SELECT object_key FROM uploads JOIN removed_album_photos ON photo=id').get().object_key;
  await s.share(s.objects.get(removed));
  assert.equal(s.count('posts'), before + 3);
});

test('a photo turned upright by the site matches its original and its turned copy', async () => {
  for (const [original, angle] of [[jpeg(1), 90], [jpeg(1, 6), 180], [jpeg(1, 3), 270]]) {
    const s = await setup();
    const {id} = await s.share(original, s.other), turned = cleanPhoto(original, angle).bytes;
    s.sqlite.prepare("UPDATE uploads SET object_key=object_key||? WHERE post=?").run('-rot' + angle, id);
    await s.share(original);
    await s.share(turned);
    assert.equal(s.count('uploads'), 1, String(angle));
  }
});

test('photos stored before December, without their orientation, match the same file', async () => {
  const s = await setup();
  const png = (...extra) => { const chunk = (type, data) => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length); b.write(type, 4); Buffer.from(data).copy(b, 8); return b; };
    return Uint8Array.from(Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', Buffer.alloc(13)), ...extra, chunk('IDAT', [7]), chunk('IEND', [])])); };
  for (const [plain, tagged] of [[jpeg(1), jpeg(1, 6)], [png(), png(Buffer.from(pngOrientation(6)))]]) {
    const {id} = await s.share(plain, s.other), before = s.count('uploads');
    await s.share(tagged);
    assert.equal(s.count('uploads'), before + 1, 'a recent upright photo is a different picture');
    s.sqlite.prepare('DELETE FROM uploads WHERE post<>?').run(id);
    s.sqlite.prepare('UPDATE uploads SET created=? WHERE post=?').run(Date.parse('2026-11-25'), id);
    await s.share(tagged);
    assert.equal(s.count('uploads'), 1);
    s.sqlite.exec('DELETE FROM uploads');
  }
});

test('a converted photo is recognised by the hash of the file it came from', async () => {
  const s = await setup(), source = createHash('sha256').update('one.heic').digest('hex');
  await s.publish({photos: [await s.stage(jpeg(1), s.other, {source})], cookie: s.other});
  await s.publish({photos: [await s.stage(jpeg(2), s.mine, {source})]});
  assert.equal(s.count('uploads'), 1);
  await s.publish({photos: [await s.stage(jpeg(3), s.mine, {source: 'nonsense'})]});
  assert.equal(s.count('uploads'), 2);
});

test('a photo stored with a second picture after its end matches the same file cleaned without it', async () => {
  const {sqlite, env} = await setup(), sha = bytes => createHash('sha256').update(bytes).digest('hex');
  const extra = Uint8Array.of(255, 216, 9, 255, 217), join = (...parts) => Uint8Array.from(Buffer.concat(parts));
  const store = (digest, key, created) => { sqlite.exec('DELETE FROM uploads'); sqlite.prepare("INSERT INTO uploads VALUES('u',1,?,'image/jpeg',?,'',NULL,?)").run(key, digest, created); };
  const seen = (picture, raw) => photoDigest(env.DB, {bytes: picture, type: 'image/jpeg'}, raw);
  const raw = join(withDetails(1), extra), old = sha(join(jpeg(1), extra));
  assert.equal(await seen(jpeg(1), raw), sha(jpeg(1)));   // nothing stored: the picture alone
  store(old, 'social/u', Date.now());
  assert.equal(await seen(jpeg(1), raw), old);
  // Also when the site has turned it upright since, or stored it without its orientation.
  store(old, 'social/u-rot90', Date.now());
  assert.equal(await seen(jpeg(1, 6), join(jpeg(1, 6), extra)), old);
  store(old, 'social/u', Date.parse('2026-11-25'));
  assert.equal(await seen(jpeg(1, 6), join(jpeg(1, 6), extra)), old);
});

test('photos sent straight with the form are checked the same way', async () => {
  const s = await setup();
  await s.share(jpeg(1), s.other);
  const form = new FormData(), id = uuid();
  form.set('id', id); form.set('title', 'T');
  for (const n of [1, 2, 2]) form.append('images', new File([jpeg(n)], 'p.jpg'));
  assert.equal((await s.call('/compose', s.mine, form)).status, 303);
  assert.equal(s.photosOf(id).length, 1);
  assert.equal(s.stored('social/'), 2);
});

test('adding photos to an album drops the ones already there or elsewhere', async () => {
  const s = await setup();
  await s.share(jpeg(9), s.other);
  const [a, b] = [await s.stage(jpeg(1)), await s.stage(jpeg(2))];
  const {id} = await s.publish({photos: [a, b], title: 'T'});
  const path = `/posts/${id}/album`;
  const edit = async (photos, revision) => s.publish({path, photos, title: 'T', body: 'x', cover: photos[0], revision});
  const [again, elsewhere, fresh] = [await s.stage(jpeg(1)), await s.stage(jpeg(9)), await s.stage(jpeg(3))];
  assert.equal((await edit([again, a, b, elsewhere, fresh], '0')).status, 200);
  assert.deepEqual(s.photosOf(id), [a, b, fresh].sort());
  assert.deepEqual(JSON.parse(s.sqlite.prepare('SELECT photo_order p FROM memory_albums').get().p), [a, b, fresh]);
  assert.equal(s.stored('social/'), 4);
  // Replacing a photo with the same file is not a duplicate: the old one is leaving.
  const swap = await s.stage(jpeg(1));
  assert.equal((await edit([swap, b, fresh], '1')).status, 200);
  assert.deepEqual(s.photosOf(id), [swap, b, fresh].sort());
  // An album always holds a photo, so a last remaining one stays even if it is elsewhere.
  const last = await s.stage(jpeg(9));
  assert.equal((await edit([last], '2')).status, 200);
  assert.deepEqual(s.photosOf(id), [last]);
});

test('a video already on the site is dropped; a different one of the same size is not', async () => {
  const s = await setup(), bytes = sampleVideo(VIDEO_PART + 50);
  await s.publish({videoId: await s.stageVideo(bytes, s.other), cookie: s.other});
  const {result} = await s.publish({videoId: await s.stageVideo(bytes)});
  assert.deepEqual(result, {html: '', url: '/memories'});
  assert.equal(s.count('memory_videos'), 1);
  assert.equal(s.count('video_uploads'), 1);
  assert.equal(s.count('video_part_digests'), 0);
  assert.equal(s.count('media_digests'), 1 + 1);   // the video, and the one the migration adds
  assert.equal(s.stored('videos/'), 1);
  const {id} = await s.publish({videoId: await s.stageVideo(bytes), body: 'Our song'});
  assert.equal(s.sqlite.prepare('SELECT body FROM posts WHERE id=?').get(id).body, 'Our song');
  assert.equal(s.count('memory_videos'), 1);
  await s.publish({videoId: await s.stageVideo(sampleVideo(VIDEO_PART + 50, 1))});
  assert.equal(s.count('memory_videos'), 2);
  s.sqlite.exec('UPDATE posts SET hidden=1');
  await s.publish({videoId: await s.stageVideo(bytes)});
  assert.equal(s.count('memory_videos'), 3);
});

test('a new photo with a duplicate video keeps the photo', async () => {
  const s = await setup(), bytes = sampleVideo(100);
  await s.publish({videoId: await s.stageVideo(bytes, s.other), cookie: s.other});
  const photo = await s.stage(jpeg(1));
  const {id} = await s.publish({videoId: await s.stageVideo(bytes), photos: [photo]});
  assert.deepEqual(s.photosOf(id), [photo]);
  assert.equal(s.sqlite.prepare('SELECT body FROM posts WHERE id=?').get(id).body, 'Shared a photo.');
});

test('the batch works out hashes for videos and yearbook photos that have none', async () => {
  const s = await setup(), bytes = sampleVideo(VIDEO_PART + 50);
  await s.publish({videoId: await s.stageVideo(bytes, s.other), cookie: s.other});
  s.sqlite.exec('DELETE FROM media_digests');
  s.sqlite.exec("INSERT INTO posts(id,author,body,created,origin) VALUES('y',2,'Then',1,'self-2')");
  s.objects.set('legacy.jpg', withDetails(5));
  assert.equal(await fillDigests(s.env, await memoryVideos(s.env.DB)), 2);
  assert.equal(await fillDigests(s.env, await memoryVideos(s.env.DB)), 0);
  const posts = s.count('posts');
  await s.publish({videoId: await s.stageVideo(bytes)});
  await s.share(jpeg(5));
  assert.equal(s.count('posts'), posts);
});

test('before migration 0046 photos are still checked and videos publish as before', async () => {
  const s = await setup({skip: ['0046_media_digests.sql']}), bytes = sampleVideo(100);
  await s.share(jpeg(1), s.other); await s.share(jpeg(1));
  assert.equal(s.count('uploads'), 1);
  for (let i = 0; i < 2; i++) assert.equal((await s.publish({videoId: await s.stageVideo(bytes)})).status, 200);
  assert.equal(s.count('memory_videos'), 2);
  assert.equal(await fillDigests(s.env, await memoryVideos(s.env.DB)), 0);
});

test('the page never mentions a dropped photo, also after a lost answer', () => {
  assert.doesNotMatch(socialScript, /match an existing album/);
  // Published photos that are missing from the memory were dropped on purpose; only ones never sent are reported.
  assert.match(socialScript, /draft\.photos\.some\(p=>!p\.uploaded&&!verified\.attached\.includes\(p\.id\)\)/);
});
