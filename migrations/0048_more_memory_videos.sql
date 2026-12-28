-- Up to 10 videos in one memory (docs/operations.md, "Videos"). A memory's first video stays in memory_videos, where the
-- media id is video/<memory id>, so existing tags and links keep working; the others are here, as video/<id>. Adds one
-- table and changes no existing rows, so it is safe to run before the Worker that uses it is deployed:
--   npx wrangler d1 execute iima-2006-alumni --remote --file migrations/0048_more_memory_videos.sql
CREATE TABLE IF NOT EXISTS memory_more_videos (
 id TEXT PRIMARY KEY,            -- the video_uploads id
 post TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
 position INTEGER NOT NULL,      -- 1 for the memory's second video, and so on
 object_key TEXT NOT NULL,
 byte_length INTEGER NOT NULL CHECK(byte_length>0),
 label TEXT NOT NULL,
 poster TEXT                     -- the still shown before it plays, taken by the face batch
);
CREATE INDEX IF NOT EXISTS memory_more_videos_post ON memory_more_videos(post);
