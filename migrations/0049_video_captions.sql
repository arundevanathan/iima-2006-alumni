-- Captions for a video, as a WebVTT file in R2 (docs/operations.md, "Videos"). "video" is the video's id as in
-- memoryVideos(): the memory's id for its first video, the upload's id for the others. Adds one table and changes no
-- existing rows, so it is safe to run before the Worker that uses it is deployed; without it no captions are offered:
--   npx wrangler d1 execute iima-2006-alumni --remote --file migrations/0049_video_captions.sql
CREATE TABLE IF NOT EXISTS video_captions (
 video TEXT PRIMARY KEY,
 object_key TEXT NOT NULL,
 language TEXT NOT NULL DEFAULT 'en'   -- of the words spoken most, e.g. en or hi
);
