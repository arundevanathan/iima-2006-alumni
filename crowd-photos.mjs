// Photos the face batch took off from 28 to 30 Dec 2026 because they showed 10 or more faces and nobody tagged. Hari had
// that rule removed on 30 Dec; no photo is hidden this way any more. What it hid stays hidden until an admin puts it
// back (docs/operations.md, "Untagged crowd photos").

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
