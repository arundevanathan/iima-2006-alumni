// "Download my photos and videos" on "Photos of you" (docs/operations.md): the originals of the member's own gallery as
// ZIP files, streamed from R2.
import { photosOfYou } from './faces.mjs';
import { memoryVideos } from './memory-video.mjs';
import { transitionOf } from './transitions.mjs';
import { locateOriginal, streamZip } from './memory-wall-download.mjs';

// A gallery that is too much for one file comes in several, so a phone never has to fetch one huge ZIP. Photo sizes are
// not in the database, so each counts as 5 MB. Even at the 15 MB upload limit a file then stays under ZIP's 4 GB limit.
const PART_ITEMS = 200, PART_BYTES = 1024 ** 3, PHOTO_BYTES = 5 * 1024 ** 2;
const isVideo = item => item.media.startsWith('video/');
const rows = async (db, query, ...args) => (await db.prepare(query).bind(...args).all()).results;
const ids = (list, kind) => JSON.stringify([...new Set(list.map(p => p.media.split('/')).filter(bits => bits[0] === kind).map(bits => bits[1]))]);

// The gallery split into files, in gallery order: [{first, items, photos, videos}], first being the place of its first item.
// The member's "then to now" video, when there is one, goes into the first file without taking a numbered place.
export async function galleryParts(db, gallery, transition = null) {
  const sizes = new Map(gallery.some(isVideo)
    ? (await rows(db, `SELECT 'video/'||id AS media,byte_length FROM ${await memoryVideos(db)} WHERE id IN (SELECT value FROM json_each(?))`,
      ids(gallery, 'video'))).map(v => [v.media, v.byte_length]) : []);
  const parts = [];
  let part, bytes;
  for (const [i, item] of gallery.entries()) {
    const size = sizes.get(item.media) ?? PHOTO_BYTES;
    if (!part || part.items.length === PART_ITEMS || bytes + size > PART_BYTES) {
      parts.push(part = {first: i + 1, items: [], photos: 0, videos: 0});
      bytes = 0;
    }
    part.items.push(item);
    part[isVideo(item) ? 'videos' : 'photos']++;
    bytes += size;
  }
  if (transition) {
    if (!parts.length) parts.push({first: 1, items: [], photos: 0, videos: 0});
    parts[0].transition = transition;
    parts[0].videos++;
  }
  return parts;
}

// One file of the member's gallery, or null when there is no such part. A missing original is left out rather than
// failing the whole download.
export async function galleryZip(env, me, number) {
  const [gallery, transition] = await Promise.all([photosOfYou(env.DB, me), transitionOf(env.MEDIA, me)]);
  const parts = await galleryParts(env.DB, gallery, transition), part = parts[number - 1];
  if (!part) return null;
  const originals = new Map((await Promise.all([
    rows(env.DB, `SELECT 'post/'||id AS media,object_key,type FROM active_uploads WHERE id IN (SELECT value FROM json_each(?))`, ids(part.items, 'post')),
    rows(env.DB, `SELECT 'legacy/'||p.id||'/'||ROW_NUMBER() OVER(PARTITION BY p.id ORDER BY ph.object_key) AS media,ph.object_key
      FROM posts p JOIN photos ph ON ph.submission=p.origin WHERE p.id IN (SELECT value FROM json_each(?))`, ids(part.items, 'legacy')),
    rows(env.DB, `SELECT 'video/'||id AS media,object_key FROM ${await memoryVideos(env.DB)} WHERE id IN (SELECT value FROM json_each(?))`, ids(part.items, 'video')),
  ])).flat().map(row => [row.media, row]));

  const files = [];
  if (part.transition) {
    const file = await locateVideo(env.MEDIA, part.transition);
    if (file) files.push({row: file.source, index: 0, object: file.object, name: 'iima-2006-then-to-now.mp4'});
  }
  for (let start = 0; start < part.items.length; start += 6) {
    const found = await Promise.all(part.items.slice(start, start + 6).map(item => {
      const row = originals.get(item.media);
      return row && (isVideo(item) ? locateVideo(env.MEDIA, row) : locateOriginal(env.MEDIA, row));
    }));
    for (const [i, file] of found.entries()) {
      const place = part.first + start + i;
      if (file) files.push({row: file.source, index: place - 1, object: file.object,
        name: 'iima-2006-' + String(place).padStart(3, '0') + '.' + file.extension});
      else console.error('Left out of gallery download', part.items[start + i].media);
    }
  }
  if (!files.length) return new Response('These photos and videos are not available right now. Please try again later.', {status: 404});
  return streamZip(env.MEDIA, files, 'iima-2006-photos-of-you' + (parts.length > 1 ? '-' + number : ''));
}

// Videos are all stored as video/mp4; a QuickTime file says so in its first bytes.
async function locateVideo(bucket, row) {
  const object = await bucket.head(row.object_key);
  if (!object?.size) return null;
  const start = await bucket.get(row.object_key, {range: {offset: 0, length: 12}});
  const brand = start?.body ? await new Response(start.body).text() : '';
  return {source: row, object, extension: brand.slice(4) === 'ftypqt  ' ? 'mov' : 'mp4'};
}
