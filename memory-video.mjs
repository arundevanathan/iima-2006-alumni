import {VIDEO_PIECE, forgetDigest, notePart, noteVideo} from './duplicates.mjs';
import {VIDEO_LIMIT_MB, VIDEOS_PER_MEMORY} from './video-client.mjs';

// Only stream a video after the caller has checked its parent Memory's visibility.
export async function serveMemoryVideo(req,bucket,row){
  const headers=new Headers({'Content-Type':'video/mp4','Accept-Ranges':'bytes','Cache-Control':'private, no-store',
    'X-Content-Type-Options':'nosniff','Vary':'Cookie'});
  const total=row.byte_length;
  const requested=req.method==='GET'?req.headers.get('Range'):null;
  let offset=0,length=total;
  if(requested!==null){
    const range=/^bytes=(\d*)-(\d*)$/i.exec(requested);
    const invalid=()=>{headers.set('Content-Range',`bytes */${total}`);return new Response(null,{status:416,headers});};
    if(!range||(!range[1]&&!range[2]))return invalid();
    if(range[1]){
      offset=Number(range[1]);
      const end=range[2]?Math.min(Number(range[2]),total-1):total-1;
      if(!Number.isSafeInteger(offset)||offset>=total||end<offset)return invalid();
      length=end-offset+1;
    }else{
      length=Math.min(Number(range[2]),total);
      if(length===0)return invalid();
      offset=total-length;
    }
    headers.set('Content-Range',`bytes ${offset}-${offset+length-1}/${total}`);
  }
  const head=req.method==='HEAD';
  const obj=head?await bucket.head(row.object_key):await bucket.get(row.object_key,requested?{range:{offset,length}}:undefined);
  if(!obj)return new Response(null,{status:404,headers:{'Cache-Control':'private, no-store'}});
  headers.set('Content-Length',String(length));
  return new Response(head?null:obj.body,{status:requested?206:200,headers});
}

// ---------- uploads (docs/operations.md, "Videos") ----------

export const VIDEO_MAX = VIDEO_LIMIT_MB * 1024 * 1024;
export const VIDEO_PART = VIDEO_PIECE;   // the smallest part R2 accepts: small enough to retry on a slow connection
const KEEP_UNPUBLISHED_MS = 7 * 24 * 60 * 60 * 1000;
const json = (data, status = 200) => Response.json(data, {status});
const say = (message, status = 400) => new Response(message, {status});
const q = (db, query, ...args) => db.prepare(query).bind(...args);

// Migration 0045 may not have run yet. Only a positive answer is remembered, per database binding.
const ready = new WeakSet();
export async function videoSchema(db) {
  if (ready.has(db)) return true;
  try { await q(db, 'SELECT post FROM memory_video_posters LIMIT 0').all(); } catch { return false; }
  ready.add(db);
  return true;
}

// The same for migration 0048. Without it a memory can still hold one video.
const readyMore = new WeakSet();
export async function moreVideosSchema(db) {
  if (readyMore.has(db)) return true;
  try { await q(db, 'SELECT id FROM memory_more_videos LIMIT 0').all(); } catch { return false; }
  readyMore.add(db);
  return true;
}

// The same for migration 0049. Without it no video has captions.
const readyCaptions = new WeakSet();
export async function captionsSchema(db) {
  if (readyCaptions.has(db)) return true;
  try { await q(db, 'SELECT video FROM video_captions LIMIT 0').all(); } catch { return false; }
  readyCaptions.add(db);
  return true;
}

// The captions of a video, for its on/off button. The caller has checked that the reader may see the video.
export async function serveCaptions(db, bucket, id) {
  const row = await captionsSchema(db) && await q(db, 'SELECT object_key FROM video_captions WHERE video=?', id).first();
  const file = row && await bucket.get(row.object_key);
  return file ? new Response(file.body, {headers: {'Content-Type': 'text/vtt; charset=utf-8', 'Cache-Control': 'private, no-cache',
    'X-Content-Type-Options': 'nosniff', 'Vary': 'Cookie'}}) : new Response(null, {status: 404, headers: {'Cache-Control': 'private, no-store'}});
}

// Every video in a memory as a table to select from: id (its media id is 'video/'||id), post, position, object_key,
// byte_length, label, poster and captions (their language, or null). The first video's id is the memory's own. "where" narrows both halves, by v.post.
export async function memoryVideos(db, where = '') {
  const poster = await videoSchema(db) ? '(SELECT s.object_key FROM memory_video_posters s WHERE s.post=v.post)' : 'NULL';
  const captioned = await captionsSchema(db);
  const captions = id => captioned ? `(SELECT c.language FROM video_captions c WHERE c.video=${id})` : 'NULL';
  return `(SELECT v.post AS id,v.post,0 AS position,v.object_key,v.byte_length,v.label,${poster} AS poster,${captions('v.post')} AS captions FROM memory_videos v ${where}${
    await moreVideosSchema(db) ? ` UNION ALL SELECT v.id,v.post,v.position,v.object_key,v.byte_length,v.label,v.poster,${captions('v.id')} FROM memory_more_videos v ${where}` : ''})`;
}

// Keep the still for a video, by its id.
export const savePoster = (db, post, id, key) => id === post
  ? q(db, 'INSERT INTO memory_video_posters VALUES(?,?) ON CONFLICT(post) DO UPDATE SET object_key=excluded.object_key', post, key).run()
  : q(db, 'UPDATE memory_more_videos SET poster=? WHERE id=? AND post=?', key, id, post).run();

// MP4 and QuickTime files are made of boxes: a 4-byte size, then a 4-letter name.
const isVideo = bytes => bytes.length > 12 && ['ftyp', 'moov', 'mdat', 'wide', 'free', 'skip'].includes(String.fromCharCode(...bytes.subarray(4, 8)));

// POST /compose/video (start or resume), /compose/video/part and /compose/video/finish. Null for any other path.
export async function videoUploadRoute({req, env, me, u, limit}) {
  const step = {'/compose/video': 'start', '/compose/video/part': 'part', '/compose/video/finish': 'finish'}[u.pathname];
  if (!step) return null;
  const db = env.DB;
  if (!await videoSchema(db)) return say('Videos cannot be shared yet. Please try again later.', 503);
  const form = step === 'part' ? null : await req.formData();
  const id = String((form || u.searchParams).get('id') || '');
  if (!/^[a-f0-9-]{36}$/.test(id)) return say('Video unavailable.');
  let row = await q(db, 'SELECT * FROM video_uploads WHERE id=?', id).first();
  if (row && (row.owner !== me || row.post)) return say('Video unavailable.', 404);

  if (step === 'start') {
    const size = Number(form.get('size'));
    if (!Number.isSafeInteger(size) || size < 1) return say('Choose a video.');
    if (size > VIDEO_MAX) return say(`Each video must be ${VIDEO_LIMIT_MB} MB or smaller.`);
    if (row && row.byte_length !== size) return say('This is a different video. Remove it and choose it again.');
    if (!row) {
      if (!await limit('video:' + me, 60, 100)) return say('Video upload limit reached. Try again later.', 429);
      const key = 'videos/' + crypto.randomUUID();
      const upload = await env.MEDIA.createMultipartUpload(key, {httpMetadata: {contentType: 'video/mp4'}});
      await q(db, 'INSERT INTO video_uploads(id,owner,object_key,upload_id,byte_length,created) VALUES(?,?,?,?,?,?)',
        id, me, key, upload.uploadId, size, Date.now()).run();
      row = {ready: 0};
    }
    const parts = (await q(db, 'SELECT part FROM video_upload_parts WHERE video=? ORDER BY part', id).all()).results.map(p => p.part);
    return json({partSize: VIDEO_PART, parts, ready: !!row.ready});
  }

  if (!row) return say('Video unavailable.', 404);
  if (row.ready) return json({id});
  const total = Math.ceil(row.byte_length / VIDEO_PART);
  const upload = env.MEDIA.resumeMultipartUpload(row.object_key, row.upload_id);

  if (step === 'part') {
    const part = Number(u.searchParams.get('part'));
    if (!Number.isInteger(part) || part < 1 || part > total) return say('Video unavailable.');
    const expected = part < total ? VIDEO_PART : row.byte_length - (total - 1) * VIDEO_PART;
    if (Number(req.headers.get('Content-Length')) > VIDEO_PART) return say('That part of the video is too large.');
    const bytes = new Uint8Array(await req.arrayBuffer());
    if (bytes.length !== expected) return say('Part of the video did not arrive. Try again.');
    if (part === 1 && !isVideo(bytes)) return say('Choose an MP4 or MOV video.');
    const {etag} = await upload.uploadPart(part, bytes);
    await notePart(db, id, part, bytes);
    await q(db, 'INSERT INTO video_upload_parts VALUES(?,?,?) ON CONFLICT(video,part) DO UPDATE SET etag=excluded.etag', id, part, etag).run();
    return json({part});
  }

  const parts = (await q(db, 'SELECT part,etag FROM video_upload_parts WHERE video=? ORDER BY part', id).all()).results;
  if (parts.length !== total) return say('Part of the video did not arrive. Try again.', 409);
  try { await upload.complete(parts.map(p => ({partNumber: p.part, etag: p.etag}))); }
  catch (error) {
    // The answer to an earlier, successful finish may have been lost.
    if ((await env.MEDIA.head(row.object_key))?.size !== row.byte_length) throw error;
  }
  await noteVideo(db, id, row.object_key, total);
  await q(db, 'UPDATE video_uploads SET ready=1 WHERE id=?', id).run();
  return json({id});
}

// Why these uploads cannot go into one memory, or '' when they can.
export async function videosProblem(db, ids, me) {
  if (!ids.length) return '';
  if (ids.length > VIDEOS_PER_MEMORY || new Set(ids).size !== ids.length) return `Choose up to ${VIDEOS_PER_MEMORY} distinct videos.`;
  const found = await videoSchema(db) && await q(db, `SELECT count(*) AS n FROM video_uploads
    WHERE id IN (SELECT value FROM json_each(?)) AND owner=? AND ready=1 AND post IS NULL`, JSON.stringify(ids), me).first();
  if (found?.n !== ids.length) return `${ids.length > 1 ? 'A' : 'The'} video has not finished uploading. Try again.`;
  if (ids.length > 1 && !await moreVideosSchema(db)) return 'Only one video can be shared in a memory for now.';
  return '';
}

// Statements that attach uploaded videos to a new memory, in this order.
export const publishVideos = (db, ids, me, post, label) => ids.flatMap((id, position) => [
  position
    ? q(db, 'INSERT INTO memory_more_videos(id,post,position,object_key,byte_length,label) SELECT id,?,?,object_key,byte_length,? FROM video_uploads WHERE id=? AND owner=? AND ready=1 AND post IS NULL', post, position, label, id, me)
    : q(db, 'INSERT INTO memory_videos(post,object_key,byte_length,label) SELECT ?,object_key,byte_length,? FROM video_uploads WHERE id=? AND owner=? AND ready=1 AND post IS NULL', post, label, id, me),
  q(db, 'UPDATE video_uploads SET post=? WHERE id=? AND owner=? AND post IS NULL', post, id, me),
]);

// Videos are large, so one that was never published is deleted after a week.
export async function cleanVideos(env) {
  const db = env.DB;
  if (!await videoSchema(db)) return 0;
  const old = (await q(db, 'SELECT id,object_key,upload_id,ready FROM video_uploads WHERE post IS NULL AND created<? LIMIT 20',
    Date.now() - KEEP_UNPUBLISHED_MS).all()).results;
  for (const row of old) {
    // Claim the row first: a memory published at this moment keeps its video.
    const claimed = await q(db, 'DELETE FROM video_uploads WHERE id=? AND post IS NULL RETURNING id', row.id).first();
    if (!claimed) continue;
    await q(db, 'DELETE FROM video_upload_parts WHERE video=?', row.id).run();
    await forgetDigest(db, row);
    if (row.ready) await env.MEDIA.delete(row.object_key);
    else await env.MEDIA.resumeMultipartUpload(row.object_key, row.upload_id).abort().catch(() => {});   // R2 drops these itself after a week
  }
  return old.length;
}

// The picture for a video, wherever the site shows a thumbnail of it: a plain play sign until the batch has taken a still.
export const noPoster = () => new Response('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480"><rect width="640" height="480" fill="#101010"/><circle cx="320" cy="240" r="58" fill="none" stroke="#fff" stroke-width="8"/><path d="M302 208l54 32-54 32z" fill="#fff"/></svg>',
  {headers: {'Content-Type': 'image/svg+xml', 'Cache-Control': 'private, no-store'}});
