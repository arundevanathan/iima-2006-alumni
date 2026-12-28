-- Photos of many people with nobody tagged, taken off by the face batch (docs/operations.md, "Untagged crowd photos").
-- state 'removed': the batch hid it (removed_album_photos); 'kept': never take this photo off, for example because an
-- admin put it back. Adds one table and changes no existing rows, so it is safe to run before the Worker is deployed;
-- until it has run, no photo is taken off:
--   npx wrangler d1 execute iima-2006-alumni --remote --file migrations/0047_crowd_photos.sql
CREATE TABLE IF NOT EXISTS crowd_photos (
 photo TEXT PRIMARY KEY REFERENCES uploads(id),
 post TEXT NOT NULL,
 faces INTEGER NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('removed','kept')),
 changed INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS crowd_photos_state ON crowd_photos(state,changed);
