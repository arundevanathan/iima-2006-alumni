// /official-pics: the official photographer's pictures in one place.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, body } from './fixture.mjs';

const uuid = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
function world() {
  const w = fixture(); let next = 1;
  w.sqlite.exec("INSERT INTO roster VALUES(88,'Organiser','D9','Org'); INSERT INTO topics(id,title,kind) VALUES('reunion-official-pictures','Reunion Official Pictures','Event')");
  w.album = (title, count, author = 88, topic = true) => {
    const post = uuid(next++), photos = Array.from({length: count}, () => uuid(next++));
    w.sqlite.prepare('INSERT INTO posts(id,author,body,created) VALUES(?,?,?,?)').run(post, author, 'Pictures', next);
    for (const id of photos) w.sqlite.prepare('INSERT INTO uploads VALUES(?,?,?,?,?,?,?,?)').run(id, author, 'social/' + id, 'image/jpeg', id, '', post, 1);
    w.sqlite.prepare('INSERT INTO memory_albums VALUES(?,?,?,?)').run(post, title, photos[0], JSON.stringify([...photos].reverse()));
    if (topic) w.sqlite.prepare("INSERT INTO memory_about VALUES(?,'topic','reunion-official-pictures')").run(post);
    return {post, photos};
  };
  let visit = 0;
  w.get = async path => body(await w.call(path, await w.session(2, 'ab' + visit++)));
  return w;
}
const shown = html => [...html.matchAll(/data-album-photo href="\/media\/post\/([\w-]+)"/g)].map(m => m[1]);

test('it needs sign-in, and says so when there is nothing yet', async () => {
  const w = world();
  assert.equal((await w.call('/official-pics')).status, 303);
  assert.match(await w.get('/official-pics'), /on their way/);
});

test('days and parts are in order, photos in album order, and only the official albums count', async () => {
  const w = world(), two = w.album('Reunion Official Pictures · Day 2 · Part 1', 2), ten = w.album('Reunion Official Pictures · Day 1 · Part 10', 2),
    one = w.album('Reunion Official Pictures · Day 1 · Part 2', 2);
  w.album('Day 1 by a batchmate', 2, 2); w.album('Day 1 on another subject', 2, 88, false);
  const order = [one, ten, two].flatMap(a => [...a.photos].reverse());
  const html = await w.get('/official-pics');
  assert.deepEqual(shown(html), order);
  assert.match(html, /All days <span>6</);
  assert.doesNotMatch(html, /Every picture|Tap one/);
  assert.match(html, new RegExp(`data-memory-href="/posts/${one.post}#photo-post-${one.photos[1]}"`));
  assert.deepEqual(shown(await w.get('/official-pics?day=2')), [...two.photos].reverse());
  assert.equal(shown(await w.get('/official-pics?day=9')).length, 6);
});

test('hidden albums and removed photos leave the page', async () => {
  const w = world(), a = w.album('Day 1 · Part 1', 3), b = w.album('Day 1 · Part 2', 2);
  w.sqlite.prepare('INSERT INTO removed_album_photos VALUES(?,1)').run(a.photos[0]);
  w.sqlite.prepare('UPDATE posts SET hidden=1 WHERE id=?').run(b.post);
  assert.deepEqual(shown(await w.get('/official-pics')), [a.photos[2], a.photos[1]]);
});

test('there is no 300 limit: every photo of every part is in the one album', async () => {
  const w = world(); w.album('Day 1 · Part 1', 300); w.album('Day 1 · Part 2', 300); w.album('Day 2 · Part 1', 30);
  const html = await w.get('/official-pics');
  assert.equal(new Set(shown(html)).size, 630);
});

test('Home, Memories, the topic page and the gallery show one card for the whole album', async () => {
  const w = world(), one = w.album('Day 1 · Part 1', 3), two = w.album('Day 1 · Part 2', 4), three = w.album('Day 2 · Part 1', 5);
  const other = w.album('A batchmate album', 2, 2);
  for (const path of ['/', '/memories', '/topics/reunion-official-pictures', '/gallery']) {
    const html = await w.get(path);
    assert.equal(html.match(/href="\/official-pics"[^>]*>Tap to open album · 12 photos/g)?.length, 1, path);
    assert.ok(html.includes(`data-post="${one.post}"`) && html.includes(`data-post="${other.post}"`), path);
    assert.ok(!html.includes(two.post) && !html.includes(three.post), path);
    assert.ok(html.includes(`href="/posts/${other.post}">Tap to open album · 2 photos`), path);
  }
  const own = await w.get('/people/88');
  assert.ok(own.includes('Tap to open album · 12 photos') && !own.includes(two.post));
  assert.match(await w.get('/posts/' + two.post), /4 photos/);
});

test('official videos count too', async () => {
  const w = world(), post = uuid(900); w.album('Day 1 · Part 1', 2);
  w.sqlite.prepare('INSERT INTO posts(id,author,body,created) VALUES(?,88,?,1)').run(post, 'Official videos, Day 1');
  w.sqlite.prepare("INSERT INTO memory_about VALUES(?,'topic','reunion-official-pictures')").run(post);
  w.sqlite.prepare('INSERT INTO memory_videos VALUES(?,?,?,?)').run(post, 'v.mp4', 5, 'Stage video');
  assert.match(await w.get('/official-pics?day=1'), new RegExp(`src="/media/video/${post}"`));
  assert.match(await w.get('/memories'), /2 photos · 1 video </);
});
