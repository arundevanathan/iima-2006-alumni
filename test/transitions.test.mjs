// "Then to now" videos on profiles, "Photos of you" and its download.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, body } from './fixture.mjs';

function world() {
  const w = fixture(), {env, objects} = w;
  const meta = key => objects.has(key) ? {size: objects.get(key).length, etag: key} : null;
  env.MEDIA.head = async key => meta(key);
  env.MEDIA.get = async (key, options) => {
    if (!meta(key)) return null;
    const {offset = 0, length = Infinity} = options?.range || {};
    return {...meta(key), httpMetadata: {contentType: key.endsWith('.mp4') ? 'video/mp4' : 'image/jpeg'},
      body: new Blob([objects.get(key).subarray(offset, offset + length)]).stream()};
  };
  let visit = 0;
  w.as = async (member, path, headers) => w.call(path, await w.session(member, 'ab' + visit++), undefined, headers);
  w.clip = member => { objects.set(`transitions/${member}.mp4`, Buffer.from('clip of ' + member)); objects.set(`transitions/${member}.jpg`, Buffer.from('still')); };
  w.sqlite.exec("INSERT INTO profile_fields(member,field,value) VALUES(2,'thenPhotoObject','then.jpg'),(2,'nowPhotoObject','now.jpg')");
  return w;
}

test('a profile shows the video first and keeps Then and Now', async () => {
  const w = world(), before = await body(await w.as(1, '/people/2'));
  assert.doesNotMatch(before, /data-transition/);
  assert.match(before, /<h2>Then \/ Now<\/h2>/);
  w.clip(2);
  const page = await body(await w.as(1, '/people/2'));
  assert.match(page, /<video [^>]*data-transition src="\/media\/transition\/2"/);
  assert.ok(page.indexOf('data-transition') < page.indexOf('then-now-grid'));
  assert.match(page, /profile-photo\/2\/then/);
  assert.match(page, /profile-photo\/2\/now/);
  assert.doesNotMatch(await body(await w.as(2, '/people/1')), /data-transition/);
});

test('the video streams with ranges to signed-in members only', async () => {
  const w = world(); w.clip(2);
  assert.equal((await w.call('/media/transition/2')).status, 303);
  const whole = await w.as(1, '/media/transition/2');
  assert.equal(whole.headers.get('Content-Type'), 'video/mp4');
  assert.equal(await whole.text(), 'clip of 2');
  const part = await w.as(1, '/media/transition/2', {Range: 'bytes=0-3'});
  assert.equal(part.status, 206);
  assert.equal(await part.text(), 'clip');
  assert.equal(await (await w.as(1, '/media/transition/2?w=768')).text(), 'still');
  assert.equal((await w.as(1, '/media/transition/1')).status, 404);
});

test('it is offered on your own Photos of you and in the download, even with no tagged photos', async () => {
  const w = world(); w.clip(2);
  const page = await body(await w.as(2, '/photos-of-you'));
  assert.match(page, /href="\/media\/transition\/2" download="iima-2006-then-to-now\.mp4"/);
  assert.match(page, /1 video of you/);
  const zip = await (await w.as(2, '/photos-of-you.zip')).text();
  assert.match(zip, /iima-2006-then-to-now\.mp4/);
  assert.match(zip, /clip of 2/);
  assert.doesNotMatch(await body(await w.as(1, '/photos-of-you')), /transition/);
  assert.equal((await w.as(1, '/photos-of-you.zip')).status, 404);
});

test('each video has its own page, and /transition is your own', async () => {
  const w = world(); w.clip(2);
  const page = await body(await w.as(1, '/people/2/transition'));
  assert.match(page, /class="transition-page">[^>]*data-transition src="\/media\/transition\/2"/);
  assert.doesNotMatch(page, /Save this video/);
  assert.match(await body(await w.as(2, '/people/2/transition')), /Save this video/);
  assert.match(await body(await w.as(1, '/people/2')), /href="\/people\/2\/transition"/);
  assert.equal((await w.as(2, '/transition')).headers.get('Location'), '/people/2/transition');
  assert.match(await body(await w.as(1, '/transition')), /no then to now video for you yet/);
  assert.equal((await w.as(2, '/people/1/transition')).headers.get('Location'), '/people/1');
  assert.equal((await w.as(2, '/people/999/transition')).status, 404);
  assert.equal((await w.call('/transition')).headers.get('Location'), '/signin?next=%2Ftransition');
  assert.equal((await w.call('/people/2/transition')).headers.get('Location'), '/signin?next=%2Fpeople%2F2%2Ftransition');
  assert.match(await body(await w.call('/signin?id=2&next=%2Ftransition')), /name="next" value="\/transition"/);
});

test('the download says the video is in it', async () => {
  const w = world(); w.clip(2);
  assert.match(await body(await w.as(2, '/photos-of-you')), /then to now video is included, as <strong>iima-2006-then-to-now\.mp4/);
});
