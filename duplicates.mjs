// A photo or video that is already on the site is dropped when someone shares it again, without telling them
// (docs/operations.md, "Duplicate uploads"). "visible" is the worker's condition on posts p for what batchmates can see:
// a hidden, deleted or removed copy never counts, or the new one would vanish with nothing in its place.
import {cleanPhoto, jpegOrientation, pngOrientation} from './image-orientation.mjs';

// Videos arrive in parts of this size and are hashed part by part, so changing it makes every stored video hash useless.
export const VIDEO_PIECE = 5 * 1024 * 1024;
// Until this day photos were stored without their orientation (9388d71).
const ORIENTATION_KEPT = Date.parse('2026-12-02T00:00:00+05:30');
const FILL_PHOTOS = 20;

const q = (db, query, ...args) => db.prepare(query).bind(...args);
const all = async (db, query, ...args) => (await q(db, query, ...args).all()).results;
export const sha256 = async value => [...new Uint8Array(await crypto.subtle.digest('SHA-256',
  typeof value === 'string' ? new TextEncoder().encode(value) : value))].map(byte => byte.toString(16).padStart(2, '0')).join('');

// Migration 0046 may not have run yet. Only a positive answer is remembered, per database binding.
const ready = new WeakSet();
export async function digestSchema(db) {
  if (ready.has(db)) return true;
  try { await q(db, 'SELECT video FROM video_part_digests LIMIT 0').all(); } catch { return false; }
  ready.add(db);
  return true;
}

// A cleaned photo without the orientation tag cleanPhoto wrote, or null if it has none.
function withoutOrientation({bytes, type}) {
  const [at, length] = type === 'image/png' ? [33, pngOrientation(1).length] : [2, jpegOrientation(1).length];
  const tagged = type === 'image/png' ? String.fromCharCode(...bytes.subarray(37, 41)) === 'eXIf' : bytes[2] === 255 && bytes[3] === 225;
  if (!tagged) return null;
  const plain = new Uint8Array(bytes.length - length);
  plain.set(bytes.subarray(0, at)); plain.set(bytes.subarray(at + length), at);
  return plain;
}

// Where a JPEG's picture data starts, or 0.
function scanStart(bytes) {
  for (let at = 2; at + 4 <= bytes.length && bytes[at] === 255;) {
    if (bytes[at + 1] === 218) return at;
    at += bytes[at + 1] === 255 ? 1 : 2 + bytes[at + 2] * 256 + bytes[at + 3];
  }
  return 0;
}
// What the sent file had after the picture that cleanPhoto left out, such as a second picture. It used to be stored.
function leftOut({bytes, type}, raw) {
  const from = type === 'image/jpeg' && scanStart(raw);
  return from ? raw.subarray(from + bytes.length - scanStart(bytes)) : new Uint8Array();
}

// The hash to store for a photo. It names the file as it was first shared: the site may since have turned that photo
// upright, or stored it without its orientation or with what followed the picture. raw is the file as sent; source is
// the hash of the original file when the page converted it.
export async function photoDigest(db, clean, raw, source) {
  if (/^[a-f0-9]{64}$/.test(source || '')) return source;
  const tail = leftOut(clean, raw), own = await sha256(clean.bytes);
  for (const end of tail.length ? [new Uint8Array(), tail] : [tail]) {
    const digest = bytes => new Blob([bytes, end]).arrayBuffer().then(sha256);
    const same = await digest(clean.bytes);
    if (await q(db, 'SELECT 1 AS ok FROM uploads WHERE digest=? LIMIT 1', same).first()) return same;
    for (const angle of [90, 180, 270]) {
      const original = await digest(cleanPhoto(clean.bytes, 360 - angle).bytes);
      if (await q(db, 'SELECT 1 AS ok FROM uploads WHERE digest=? AND object_key LIKE ? LIMIT 1', original, '%-rot' + angle).first()) return original;
    }
    const plain = withoutOrientation(clean);
    if (plain) {
      const older = await digest(plain);
      if (await q(db, 'SELECT 1 AS ok FROM uploads WHERE digest=? AND created<? LIMIT 1', older, ORIENTATION_KEPT).first()) return older;
    }
  }
  return own;
}

// Which of these hashes belong to a photo batchmates can see. In the memory being edited, only the photos in keep count.
export async function knownPhotos(db, visible, digests, post = '', keep = []) {
  if (!digests.length) return new Set();
  const list = JSON.stringify(digests);
  const found = await all(db, `SELECT u.digest FROM active_uploads u JOIN posts p ON p.id=u.post
    WHERE u.digest IN (SELECT value FROM json_each(?)) AND (u.post<>? OR u.id IN (SELECT value FROM json_each(?))) AND ${visible}`,
    list, post, JSON.stringify(keep));
  if (await digestSchema(db)) found.push(...await all(db, `SELECT d.digest FROM media_digests d JOIN photos ph ON ph.object_key=d.object_key
    JOIN posts p ON p.origin=ph.submission WHERE d.digest IN (SELECT value FROM json_each(?)) AND ${visible}`, list));
  return new Set(found.map(row => row.digest));
}

// The uploaded, unpublished photos among ids (in album order) that are on the site already or repeat an earlier one.
export async function duplicatePhotos(db, visible, ids, post) {
  const staged = await all(db, 'SELECT id,digest,object_key FROM uploads WHERE post IS NULL AND id IN (SELECT value FROM json_each(?))', JSON.stringify(ids));
  staged.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
  const known = await knownPhotos(db, visible, staged.map(photo => photo.digest), post, ids);
  return staged.filter(photo => known.has(photo.digest) || !known.add(photo.digest));
}

// The uploaded, unpublished videos among ids that batchmates can see already or that repeat an earlier one. "videos" is
// memoryVideos(db) from memory-video.mjs.
export async function duplicateVideos(db, visible, videos, ids) {
  if (!ids.length || !await digestSchema(db)) return [];
  const staged = await all(db, `SELECT v.id,v.object_key,d.digest,EXISTS(SELECT 1 FROM media_digests same
      JOIN ${videos} mv ON mv.object_key=same.object_key JOIN posts p ON p.id=mv.post
      WHERE same.digest=d.digest AND same.object_key<>d.object_key AND ${visible}) AS known
    FROM video_uploads v JOIN media_digests d ON d.object_key=v.object_key
    WHERE v.post IS NULL AND v.id IN (SELECT value FROM json_each(?))`, JSON.stringify(ids));
  staged.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
  const seen = new Set();
  return staged.filter(video => video.known || seen.size === seen.add(video.digest).size);
}

// Statements that forget dropped uploads. Delete their files (dropFiles) only after these have run.
export const forgetPhotos = (db, photos) => photos.length
  ? [q(db, 'DELETE FROM uploads WHERE post IS NULL AND id IN (SELECT value FROM json_each(?))', JSON.stringify(photos.map(photo => photo.id)))] : [];
export const forgetVideos = (db, videos) => videos.flatMap(video => [
  q(db, 'DELETE FROM video_upload_parts WHERE video=?', video.id),
  q(db, 'DELETE FROM video_uploads WHERE id=? AND post IS NULL', video.id),
  q(db, 'DELETE FROM media_digests WHERE object_key=?', video.object_key)]);
export async function dropFiles(env, files, widths) {
  const keys = files.flatMap(({object_key: key}) => [key, ...widths.flatMap(width =>
    [`variants/webp-v1/${width}/${key}`, `variants/webp-v1-original/${width}/${key}`])]);
  const results = await Promise.allSettled(keys.map(key => env.MEDIA.delete(key)));
  for (const failed of results.filter(result => result.status === 'rejected')) console.error('drop duplicate', failed.reason?.message);
}

// Hash a video while it arrives, so a finished one never has to be read back.
export async function notePart(db, video, part, bytes) {
  if (await digestSchema(db)) await q(db, 'INSERT OR REPLACE INTO video_part_digests VALUES(?,?,?)', video, part, await sha256(bytes)).run();
}
export async function noteVideo(db, video, key, total) {
  if (!await digestSchema(db)) return;
  const parts = await all(db, 'SELECT digest FROM video_part_digests WHERE video=? ORDER BY part', video);
  if (parts.length === total) await q(db, 'INSERT OR REPLACE INTO media_digests VALUES(?,?)', key, await sha256(parts.map(row => row.digest).join(''))).run();
  await q(db, 'DELETE FROM video_part_digests WHERE video=?', video).run();
}
// For an upload that was never published.
export async function forgetDigest(db, {id, object_key: key}) {
  if (!await digestSchema(db)) return;
  await q(db, 'DELETE FROM video_part_digests WHERE video=?', id).run();
  await q(db, 'DELETE FROM media_digests WHERE object_key=?', key).run();
}

const read = async (env, key, range) => {
  const object = await env.MEDIA.get(key, range && {range});
  return object && new Uint8Array(await new Response(object.body).arrayBuffer());
};
// In the batch: hashes for published videos (memoryVideos(db)) and yearbook photos that have none. One video at a time, as they are large.
export async function fillDigests(env, videos) {
  const db = env.DB;
  if (!await digestSchema(db)) return 0;
  const save = (key, digest) => q(db, 'INSERT OR IGNORE INTO media_digests VALUES(?,?)', key, digest).run();
  let filled = 0;
  for (const {object_key: key} of await all(db, `SELECT DISTINCT object_key FROM photos
    WHERE object_key NOT IN (SELECT object_key FROM media_digests) LIMIT ?`, FILL_PHOTOS)) {
    const bytes = await read(env, key);
    if (!bytes) continue;
    await save(key, await sha256((cleanPhoto(bytes) || {bytes}).bytes));
    filled++;
  }
  const video = await q(db, `SELECT object_key,byte_length FROM ${videos} WHERE object_key NOT IN (SELECT object_key FROM media_digests) LIMIT 1`).first();
  if (video) {
    let digests = '';
    for (let offset = 0; offset < video.byte_length; offset += VIDEO_PIECE) {
      const bytes = await read(env, video.object_key, {offset, length: Math.min(VIDEO_PIECE, video.byte_length - offset)});
      if (!bytes) return filled;
      digests += await sha256(bytes);
    }
    await save(video.object_key, await sha256(digests));
    filled++;
  }
  return filled;
}
