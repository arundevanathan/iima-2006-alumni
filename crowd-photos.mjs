// Photos of many people in which nobody is tagged are taken off their memory after each face tagging pass
// (docs/operations.md, "Untagged crowd photos"). They are hidden the way the album editor hides a photo, never erased,
// and an admin can put them back.

export const CROWD_FACES = 10;   // this many faces or more is a crowd

const q = (db, query, ...args) => db.prepare(query).bind(...args);
const all = async (db, query, ...args) => (await q(db, query, ...args).all()).results;

// Migration 0047 may not have run yet. Only a positive answer is remembered, per database binding.
const ready = new WeakSet();
export async function crowdSchema(db) {
  if (ready.has(db)) return true;
  try { await q(db, 'SELECT photo FROM crowd_photos LIMIT 0').all(); } catch { return false; }
  ready.add(db);
  return true;
}

// Only a finished scan counts: a photo still waiting, failed or unreadable may well show a batchmate. A match of any
// kind (a tag waiting in shadow, or someone who pressed Not me) also means the photo is not just strangers.
// Left alone: photos shared on their own or imported by hand, and photos a Literary Desk story uses.
// CROSS JOIN keeps the order: the scans once, then one lookup each. Left to itself SQLite read every scan for every
// memory and every tag for every photo, which went over D1's CPU limit (28 Dec 2026).
const crowds = visible => `SELECT u.id,u.post,s.faces FROM face_scans s
  CROSS JOIN uploads u ON u.id=substr(s.media,6) CROSS JOIN posts p ON p.id=u.post
  WHERE s.media LIKE 'post/%' AND s.status='done' AND s.faces>=?1 AND p.origin IS NULL AND ${visible}
    AND NOT EXISTS(SELECT 1 FROM crowd_photos c WHERE c.photo=u.id)
    AND NOT EXISTS(SELECT 1 FROM removed_album_photos r WHERE r.photo=u.id)
    AND NOT EXISTS(SELECT 1 FROM photo_tags t WHERE t.post=u.post AND t.media=s.media AND t.kind='person')
    AND NOT EXISTS(SELECT 1 FROM face_matches m WHERE m.media=s.media)
    AND EXISTS(SELECT 1 FROM active_uploads o WHERE o.post=u.post AND o.id<>u.id)
    AND NOT EXISTS(SELECT 1 FROM literary_articles a, json_each(a.photos) j WHERE j.value=u.id)
    AND NOT EXISTS(SELECT 1 FROM literary_story_metadata l WHERE l.cover=u.id OR instr(l.links,'~'||u.id)>0)
    AND NOT EXISTS(SELECT 1 FROM literary_submission_covers l WHERE l.photo=u.id)
    AND NOT EXISTS(SELECT 1 FROM literary_submission_links l WHERE instr(l.links,'~'||u.id)>0)
  ORDER BY u.post,u.id`;

// If the album's cover was taken off, the first photo still showing takes its place.
const fixCover = (db, post) => q(db, `UPDATE memory_albums SET cover=(SELECT u.id FROM active_uploads u
    LEFT JOIN json_each(memory_albums.photo_order) j ON j.value=u.id WHERE u.post=?1 ORDER BY j.key IS NULL,CAST(j.key AS INTEGER),u.id LIMIT 1)
  WHERE post=?1 AND NOT EXISTS(SELECT 1 FROM active_uploads u WHERE u.post=?1 AND u.id=memory_albums.cover)
    AND EXISTS(SELECT 1 FROM active_uploads u WHERE u.post=?1)`, post);

// Take off every untagged crowd photo; a memory always keeps at least one photo. Returns how many went.
export async function removeCrowdPhotos(db, visible) {
  if (!await crowdSchema(db)) return 0;
  const byPost = new Map();
  for (const photo of await all(db, crowds(visible), CROWD_FACES)) byPost.set(photo.post, [...byPost.get(photo.post) || [], photo]);
  let removed = 0;
  for (const [post, found] of byPost) {
    const {n} = await q(db, 'SELECT count(*) n FROM active_uploads WHERE post=?', post).first();
    const gone = found.length < n ? found : found.slice(1);
    if (!gone.length) continue;
    const list = JSON.stringify(gone), stamp = Date.now();
    // Checked again as it is written: someone may have been tagged in the meantime.
    await db.batch([
      q(db, `INSERT OR IGNORE INTO crowd_photos(photo,post,faces,state,changed)
        SELECT json_extract(j.value,'$.id'),?2,json_extract(j.value,'$.faces'),'removed',?3 FROM json_each(?1) j
        WHERE NOT EXISTS(SELECT 1 FROM photo_tags t WHERE t.post=?2 AND t.media='post/'||json_extract(j.value,'$.id') AND t.kind='person')`, list, post, stamp),
      q(db, `INSERT OR IGNORE INTO removed_album_photos(photo,removed)
        SELECT c.photo,?2 FROM crowd_photos c JOIN json_each(?1) j ON c.photo=json_extract(j.value,'$.id') WHERE c.state='removed'`, list, stamp),
      fixCover(db, post),
    ]);
    removed += gone.length;
  }
  if (removed) console.log('untagged crowd photos taken off', removed);
  return removed;
}

// Put a photo back where it was, for good.
export async function restoreCrowdPhoto(db, id) {
  if (!await crowdSchema(db)) return false;
  const photo = await q(db, "SELECT post FROM crowd_photos WHERE photo=? AND state='removed'", id).first();
  if (!photo) return false;
  await db.batch([
    q(db, 'DELETE FROM removed_album_photos WHERE photo=?', id),
    q(db, "UPDATE crowd_photos SET state='kept',changed=? WHERE photo=?", Date.now(), id),
    // An album edited in the meantime no longer lists the photo: it goes at the end.
    q(db, `UPDATE memory_albums SET photo_order=json_insert(photo_order,'$[#]',?2) WHERE post=?1
      AND NOT EXISTS(SELECT 1 FROM json_each(photo_order) j WHERE j.value=?2)`, photo.post, id),
  ]);
  return true;
}

// For /admin/faces: what was taken off, latest first.
export const removedCrowdPhotos = async db => await crowdSchema(db) ? all(db, `SELECT c.photo,c.post,c.faces,r.name AS author,
    coalesce(a.title,'Shared photos') AS album FROM crowd_photos c JOIN posts p ON p.id=c.post JOIN roster r ON r.id=p.author
    LEFT JOIN memory_albums a ON a.post=c.post WHERE c.state='removed' AND p.hidden=0 ORDER BY c.changed DESC,c.post,c.photo LIMIT 500`) : [];

// The file of a photo that was taken off (nobody but an admin is served it).
export const crowdPhotoFile = async (db, id) => await crowdSchema(db) ? q(db, `SELECT u.object_key,u.type FROM crowd_photos c
  JOIN uploads u ON u.id=c.photo WHERE c.photo=? AND c.state='removed'`, id).first() : null;
