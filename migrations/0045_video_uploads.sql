-- Video uploads (docs/operations.md, "Videos"). Adds three tables and changes no existing rows, so it is safe to run
-- before the Worker that uses it is deployed:
--   npx wrangler d1 execute iima-2006-alumni --remote --file migrations/0045_video_uploads.sql
CREATE TABLE IF NOT EXISTS video_uploads (
 id TEXT PRIMARY KEY,
 owner INTEGER NOT NULL REFERENCES roster(id),
 object_key TEXT NOT NULL,
 upload_id TEXT NOT NULL,        -- the R2 multipart upload the parts belong to
 byte_length INTEGER NOT NULL CHECK(byte_length>0),
 ready INTEGER NOT NULL DEFAULT 0,
 post TEXT REFERENCES posts(id), -- set when the memory is published
 created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS video_uploads_waiting ON video_uploads(created) WHERE post IS NULL;
CREATE TABLE IF NOT EXISTS video_upload_parts (
 video TEXT NOT NULL REFERENCES video_uploads(id) ON DELETE CASCADE,
 part INTEGER NOT NULL,
 etag TEXT NOT NULL,
 PRIMARY KEY(video,part)
);
-- The still shown before a video plays, taken from the video by the face batch.
CREATE TABLE IF NOT EXISTS memory_video_posters (
 post TEXT PRIMARY KEY REFERENCES posts(id) ON DELETE CASCADE,
 object_key TEXT NOT NULL
);
