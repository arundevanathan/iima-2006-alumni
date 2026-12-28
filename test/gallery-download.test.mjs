// "Download my photos and videos" on "Photos of you".
import test from 'node:test';
import assert from 'node:assert/strict';
import { crc32 } from 'node:zlib';
import { fixture } from './fixture.mjs';
import { galleryParts } from '../gallery-download.mjs';

const MB = 1024 ** 2;

function world() {
  const w = fixture(), {sqlite, env, objects} = w;
  const meta = key => objects.has(key) ? {size: objects.get(key).length, etag: key} : null;
  env.MEDIA.head = async key => meta(key);
  env.MEDIA.get = async (key, options) => {
    if (!meta(key) || options?.onlyIf && options.onlyIf.etagMatches !== key) return null;
    const {offset = 0, length = Infinity} = options?.range || {};
    return {...meta(key), body: new Blob([objects.get(key).subarray(offset, offset + length)]).stream()};
  };
  const memory = post => sqlite.prepare('INSERT INTO posts(id,author,body,created) VALUES(?,1,?,1)').run(post, 'x');
  const tag = (post, media, member) => sqlite.prepare("INSERT INTO photo_tags(post,media,kind,target) VALUES(?,?,'person',?)").run(post, media, String(member));
  w.photo = (id, member, text = id) => {
    memory('p' + id); objects.set('social/' + id, Buffer.from(text));
    sqlite.prepare('INSERT INTO uploads VALUES(?,?,?,?,?,?,?,?)').run(id, 1, 'social/' + id, 'image/jpeg', 'h' + id, '', 'p' + id, 1);
    tag('p' + id, 'post/' + id, member);
  };
  w.video = (id, member, text, size = text.length) => {
    memory(id); objects.set('videos/' + id, Buffer.from(text));
    sqlite.prepare('INSERT INTO memory_videos VALUES(?,?,?,?)').run(id, 'videos/' + id, size, 'Video');
    tag(id, 'video/' + id, member);
  };
  let visit = 0;
  w.as = async (member, path, fields) => w.call(path, await w.session(member, 'ef' + visit++), fields);
  w.page = async member => (await w.as(member, '/photos-of-you')).text();
  return w;
}

// Reads the names and contents of a stored ZIP through its central directory.
async function unzip(response) {
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Content-Type'), 'application/zip');
  const zip = Buffer.from(await response.arrayBuffer()), end = zip.length - 22, files = [];
  assert.equal(zip.readUInt32LE(end), 0x06054b50);
  let offset = zip.readUInt32LE(end + 16);
  for (let i = 0; i < zip.readUInt16LE(end + 10); i++) {
    const length = zip.readUInt16LE(offset + 28), start = zip.readUInt32LE(offset + 42) + 30 + length;
    const data = zip.subarray(start, start + zip.readUInt32LE(offset + 24));
    assert.equal(zip.readUInt32LE(offset + 16), crc32(data));
    files.push([zip.toString('utf8', offset + 46, offset + 46 + length), data.toString()]);
    offset += 46 + length;
  }
  return files;
}

test('the button on top downloads the originals of exactly the photos and videos you are tagged in', async () => {
  const w = world();
  w.photo('u1', 2, 'my photo'); w.photo('u2', 1, 'someone else');
  w.photo('u3', 2, 'hidden'); w.sqlite.exec("UPDATE posts SET hidden=1 WHERE id='pu3'");
  w.sqlite.exec(`INSERT INTO posts(id,author,body,created,origin) VALUES('lp',1,'old',0,'sub1');
    INSERT INTO photos VALUES('sub1','old1.jpg','memory','Old one'); INSERT INTO memory_about VALUES('lp','person','2')`);
  w.objects.set('old1.jpg', Buffer.from('yearbook photo'));
  w.video('v1', 2, '\0\0\0\x14ftypqt  iphone'); w.video('v2', 2, '\0\0\0\x18ftypisomandroid'); w.video('v3', 1, 'not mine');
  const page = await w.page(2);
  assert.match(page, /<a class="cta cta-primary" href="\/photos-of-you\.zip" download>Download my photos and videos<\/a>/);
  assert.match(page, /2 photos and 2 videos of you/);
  assert.ok(page.indexOf('class="gallery-download"') < page.indexOf('data-personal-gallery'));
  const response = await w.as(2, '/photos-of-you.zip');
  assert.match(response.headers.get('Content-Disposition'), /filename="iima-2006-photos-of-you\.zip"/);
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
  assert.deepEqual((await unzip(response)).map(([name, data]) => [name.split('.')[1], data]), [
    ['jpg', 'my photo'], ['mov', '\0\0\0\x14ftypqt  iphone'], ['mp4', '\0\0\0\x18ftypisomandroid'], ['jpg', 'yearbook photo']]);
});

test('anything removed is not in the download, and a missing original does not break it', async () => {
  const w = world();
  w.photo('u1', 2); w.photo('u2', 2, 'kept'); w.photo('u3', 2); w.objects.delete('social/u3');
  w.video('v1', 2, 'also removed');
  const form = new FormData(); form.append('media', 'post/u1'); form.append('media', 'video/v1');
  await w.as(2, '/faces/gallery-remove', form);
  assert.deepEqual((await unzip(await w.as(2, '/photos-of-you.zip'))).map(f => f[1]), ['kept']);
});

test('the download needs a sign-in, and there is none with an empty gallery', async () => {
  const w = world();
  assert.equal((await w.call('/photos-of-you.zip')).status, 303);
  assert.equal((await w.as(2, '/photos-of-you.zip')).status, 404);
  assert.doesNotMatch(await w.page(2), /photos-of-you\.zip/);
});

test('a large gallery comes in parts that together hold everything once', async () => {
  const w = world();
  for (let i = 0; i < 201; i++) w.photo('u' + i, 2);
  const page = await w.page(2);
  assert.match(page, /href="\/photos-of-you\.zip\?part=1" download>Part 1 of 2<small>200 photos<\/small>/);
  assert.match(page, /href="\/photos-of-you\.zip\?part=2" download>Part 2 of 2<small>1 photo<\/small>/);
  const one = await unzip(await w.as(2, '/photos-of-you.zip?part=1')), two = await unzip(await w.as(2, '/photos-of-you.zip?part=2'));
  assert.deepEqual(two.map(f => f[0]), ['iima-2006-201.jpg']);
  assert.equal(new Set([...one, ...two].map(f => f[1])).size, 201);
  for (const part of ['0', '3', '1.5', 'x']) assert.equal((await w.as(2, '/photos-of-you.zip?part=' + part)).status, 404);
});

test('long videos are spread over parts of about 1 GB', async () => {
  const w = world();
  w.video('v1', 2, 'a', 600 * MB); w.video('v2', 2, 'b', 600 * MB); w.video('v3', 2, 'c', 1024 * MB); w.photo('u1', 2);
  const gallery = ['video/v1', 'post/u1', 'video/v2', 'video/v3'].map(media => ({media}));
  assert.deepEqual((await galleryParts(w.env.DB, gallery)).map(p => [p.first, p.photos, p.videos]), [[1, 1, 1], [3, 0, 1], [4, 0, 1]]);
});
