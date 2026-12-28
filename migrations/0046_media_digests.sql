-- Hashes for spotting a video or yearbook photo that is shared again (docs/operations.md, "Duplicate uploads"). Shared
-- photos already have one in uploads.digest. Adds two tables and changes no existing rows, so it is safe to run before
-- the Worker that uses it is deployed:
--   npx wrangler d1 execute iima-2006-alumni --remote --file migrations/0046_media_digests.sql
CREATE TABLE IF NOT EXISTS media_digests (
 object_key TEXT PRIMARY KEY,
 digest TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS media_digests_digest ON media_digests(digest);
-- One hash per 5 MB part while a video is arriving; they become one row above when it is complete.
CREATE TABLE IF NOT EXISTS video_part_digests (
 video TEXT NOT NULL,
 part INTEGER NOT NULL,
 digest TEXT NOT NULL,
 PRIMARY KEY(video,part)
);
-- This video was put on the site by hand with its phone details still inside. The page blanks those before sending, so
-- this is the hash the same file has when someone shares it. The batch works out the others itself.
INSERT OR IGNORE INTO media_digests VALUES('memory-videos/992083eb-a91c-4471-87a6-2f096b80c1db/section-b-2004.mp4','3a244621f5209e2b336b8df62ba50ed2bda146b57c26cca03b67094bb77083e5');
