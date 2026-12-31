// Captions with an on/off button (docs/operations.md, "Videos").
import test from 'node:test';
import assert from 'node:assert/strict';
import { body, fixture } from './fixture.mjs';

const POST = crypto.randomUUID(), VTT = 'WEBVTT\n\n00:00.000 --> 00:02.000\nनमस्ते, welcome back\n';
async function setup() {
  const f = fixture(), {sqlite, objects} = f;
  const me = await f.session(2, 'abc2');
  sqlite.prepare('INSERT INTO posts(id,author,body,created) VALUES(?,?,?,?)').run(POST, 2, 'Shared a video.', Date.now());
  sqlite.prepare('INSERT INTO memory_videos(post,object_key,byte_length,label) VALUES(?,?,?,?)').run(POST, 'videos/a', 5, 'Clip');
  objects.set('captions/a.vtt', Buffer.from(VTT));
  const caption = () => sqlite.prepare("INSERT INTO video_captions VALUES(?,'captions/a.vtt','hi')").run(POST);
  return {...f, me, caption};
}

test('a video with captions has a track, and the file is served as WebVTT', async () => {
  const f = await setup();
  assert.doesNotMatch(await body(await f.call('/posts/' + POST, f.me)), /<track/);
  assert.equal((await f.call(`/media/video/${POST}?captions`, f.me)).status, 404);
  f.caption();
  assert.match(await body(await f.call('/posts/' + POST, f.me)), new RegExp(`<track kind="captions" label="Captions" srclang="hi" src="/media/video/${POST}\\?captions">`));
  const r = await f.call(`/media/video/${POST}?captions`, f.me);
  assert.equal(r.headers.get('Content-Type'), 'text/vtt; charset=utf-8');
  assert.equal(await r.text(), VTT);
});

test('captions of a hidden memory, or without signing in, are not served', async () => {
  const f = await setup(); f.caption();
  assert.notEqual((await f.call(`/media/video/${POST}?captions`)).status, 200);
  f.sqlite.prepare('UPDATE posts SET hidden=1 WHERE id=?').run(POST);
  assert.equal((await f.call(`/media/video/${POST}?captions`, f.me)).status, 404);
});

test('before the migration videos work without captions', async () => {
  const f = await setup();
  f.sqlite.exec('DROP TABLE video_captions');
  const page = await body(await f.call('/posts/' + POST, f.me));
  assert.match(page, /memory-video/); assert.doesNotMatch(page, /<track/);
  assert.equal((await f.call(`/media/video/${POST}?captions`, f.me)).status, 404);
});
