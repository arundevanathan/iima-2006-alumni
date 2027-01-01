# Operations and data handling

The application runs as a Cloudflare Worker. D1 holds roster and app records. R2 holds original photos and cached responsive thumbnails. The Worker checks access before serving private media. The Images binding generates thumbnails when available.

## Deployment configuration

Cloudflare’s Git integration deploys main with the production `wrangler.toml`. For local commands use `--config wrangler.local.toml`. Use a separate configuration for any other hosted environment. Fill in its own D1 database, R2 bucket, and application origin. Configure `MAIL_FROM` and `SITE_ORIGIN` for the intended environment and supply `RESEND_API_KEY` as a Worker secret. Keep database exports, member records, photos, local environment files, and credentials out of Git. Use dedicated test addresses and verify the sender domain and its DNS authentication before enabling mail.

`ACCESS_MODE=pilot` restricts entry to invited members and admins. `ACCESS_MODE=batch` lets eligible roster members sign in with the unique address on file. Sending the link to a small group in batch mode limits invitations only.

## Database changes

New local databases can apply the checked-in migrations in order. Existing environments may have had earlier migrations applied directly. Inspect the database and its migration history, back it up, and reconcile applied changes before running the migration runner against a hosted environment.

`0002_publish_imports.sql` is a historical data migration. It creates published profiles and memories from legacy rows and approves pending seeds. Review changes against an isolated copy first if a target contains any unpublished data. Treat legacy submissions and enrichment sources as distinct from owner edits. Profile pages resolve owner edits ahead of published yearbook data and selected enrichment. An explicitly blank owner value hides a fallback.

`0014_meet_wishes.sql` adds the "Looking forward to meeting" table. It only creates a table and an index, so it is safe to run on its own against production: `npx wrangler d1 execute iima-2006-alumni --remote --file migrations/0014_meet_wishes.sql`. Until it runs, the Worker hides the feature rather than failing.

## WhatsApp story

WhatsApp Insights require a signed-in member with all seven profile requirements complete: dorm number, dorm name, current city, Life, Lately, family, a Then photo and a Now photo. Home, the owner profile and the locked Insights page show a checklist. Both story pages and all `/wa/api/` endpoints enforce this on the server; no admin bypass is applied. Existing published profile values and Then/Now photos count; explicit blank owner text values override imported values. Optional prompts are not required.

`/wa/` shows each signed-in classmate their own WhatsApp story. `/wa/batch` is the batch story. It is not in any menu; personal pages link to it. Both come from the batch WhatsApp pipeline's microsite kit, which holds every batchmate's personal data. The kit lives only in R2 under `whatsapp-v1/` and must never be committed. Load or refresh it from an unzipped kit:

```sh
tools/import-whatsapp.sh path/to/iima06-whatsapp-microsite-kit --remote
```

The script uploads people files first and the login index last, and skips `organiser/` and `data/pages/`. Until a kit is loaded, `/wa/` says the story isn't up yet.

- A classmate is matched to their story by the emails in `reminder_contacts`, then the numbers in `reminder_mobiles` (normalised to E.164), against the kit's `data/index.json`. The person id always comes from the session. Admins can preview anyone with `/wa/?person=P123`.
- Classmates with fewer than 30 messages (`QUIET_BELOW` in `whatsapp.mjs`), including those who never posted, get a short page of their own ("You're a quiet one…") with a link to the batch story. So do classmates who weren't in the group, can't be matched, or opted out, each with their own wording.
- The Worker reskins the kit pages as it serves them: site fonts instead of Google Fonts, site colours in both themes, the validated chart palette, and the site's bar. It adds a per-response nonce for their inline scripts. Responses are `private, no-store` and `noindex`.

## Theme

Pages are dark unless the visitor chooses light. The choice is a `theme` cookie, set by `POST /theme`, and the Worker flips `data-theme` on the `<html>` element before sending the page.

## Pilot checks

- Request a link to a test address, check Inbox and Junk, open the link once, and confirm that signing out invalidates the session.
- On a phone, check profile and Then / Now uploads, album creation, and a photo mention.
- Confirm that a notification opens the relevant photo or comment, and that only admins can open the admin dashboard and exports.
- Check the reunion form for a confirmed attendee and for an account without a confirmed RSVP.
- Check Admin View coverage and the analytics dashboard. Email acceptance indicates that the provider accepted the send request. Verify inbox placement separately.


## Catch-up requests and persistent notifications

Apply `0015_catchup_notifications.sql` once, followed by `0016_notification_history.sql`, before deploying the catch-up acceptance UI. Migration 0015 preserves notification IDs and read flags while extending event kinds, adds stable request IDs and acceptance timestamps, and turns existing picks into notified requests. Database triggers enqueue one request alert and one acceptance alert per request, including for roster members who have not created an account. Only the recipient may accept an exact request ID. Retrying is idempotent; withdrawn requests cannot be accepted through old links. Read and withdrawn events remain in history.

Migration 0016 backfills genuine historical likes, comments and mentions using the same deduplication keys as live events. It is safe to rerun; existing read flags remain unchanged. The actor of a historical tag edit is left unknown rather than attributed to the wrong person. Legacy events use the associated memory timestamp when their exact event time was not recorded. Signing in does not delete notifications or mark them read. The notification bell counts unread events; the inbox shows the latest 100 by timestamp with Accept request controls. Owners can also accept from Requests received on their profile. Catch-up request recipients now see the sender’s name; the previous anonymous-count behavior has been replaced.


## Mobile navigation

`navigation.mjs` owns the shared mobile bar (Home, Giving Back, Memories, Classmates, More) and its styles. It is a direct child of the body on both main-site and reskinned WhatsApp pages, outside sticky headers and content containers. Keep its dimensions and safe-area padding in this shared module. The desktop menu remains in the header. At phone widths, full-width main containers must not also have horizontal outer margins: that creates a horizontal scrollbar which reduces the usable viewport and shifts fixed navigation.


Reunion, Spotlight Us, POTY Awards, T-NITE Wars and Time Capsule were taken out of every menu on 28 December 2026, after the reunion. The pages, their access rules and their data are unchanged: `/reunion`, `/spotlight`, `/poty`, `/tnite`, `/time-capsule`. Organisers still have Organiser review under More, which links to `/poty/host`.

## Memories completion prompt

Home and Memories wrap the real memory feed in a blurred, inert preview until the same seven profile requirements as WhatsApp Insights are complete. The overlay shows completion progress, missing items and a Complete my profile action. This is deliberately a visual completion incentive: memory details, media, notifications and feed endpoints retain their existing signed-in access. The preview disables interaction and automatic infinite-feed loading within the blurred area. Completing the profile removes the treatment on the next page load. WhatsApp Insights retains its server-enforced completion requirement.


## Completion focus and catch-up masking

Incomplete profiles continue to show their incoming catch-up count and can send requests. Incoming request identities, photos and acceptance controls stay masked on profiles and in Notifications until all seven profile requirements are complete. Acceptance also checks completion on the server. Notifications remain stored and reveal normally after completion.

On an owner profile, the checklist links target stable `profile-field-*` anchors. Clicking an Add link opens the enclosing details panels, opens the exact field editor and focuses its input; photo links focus the corresponding visible upload button. Missing required fields/photos have a Required to unlock badge, while optional missing details are grouped separately. Profile headshots, company, education and optional questions are explicitly excluded from the completion rule.


## Profile and footer cleanup

Owner profiles use one compact completion summary with missing-item links and a single Continue profile action. The full seven-item checklist is collapsed under All 7 requirements. The masked catch-up section links back to this summary rather than repeating its own completion button. On mobile, missing required details appear before Then/Now photos; catch-up and optional details follow. Home no longer repeats a separate WhatsApp completion banner above the memories incentive. Own profiles omit the self-report control. The footer now contains branding and the theme switch only, since the main header and persistent mobile bar already provide navigation.


## Sign-out behavior

The server removes the session and expires the cookie. It returns a small confirmation to JavaScript clients or redirects for native form submissions; it does not request a browser-wide cache clear. The client waits up to eight seconds for confirmation, then replaces the page with the signed-out sign-in screen. A failed or timed-out request restores the Log out button and shows a retry message. Profile life text is visibly headed Life, Lately, matching the checklist and editor labels.


## Reunion browsing

Reunion attendees use two compact square-thumbnail cards per mobile row with responsive 256/480/768px image candidates. Personal reunion details are collapsed when the existing completeness rules are satisfied, and stay open when required details are missing or after a save. The review link and child/detail fragment links reopen the accordion. The agenda is a compact expandable section near the top, before personal details and the attendee list.


## Performance: completion summary, lightweight actions and in-place profile saves

**Migration 0018 (`0018_completion_summary.sql`).** Adds `profile_completion_state`, one row per roster member with current public and pilot completeness plus the city and Life, Lately shown on Home. Triggers on `profile_fields` (only dorm, nickname, city, life, family and the Then/Now photo fields), `yearbook_public`, `profile_seeds`, `roster` and legacy `photos` recompute just the changed member, in the same transaction as the write, through `profile_completion_refresh`. They replace the 0017 triggers, which evaluated the whole-roster view on every profile write. `profile_completion` keeps its meaning: the first public completion is recorded once and later edits, blank overrides or incomplete/recomplete cycles never move it. All writes inside triggers use explicit UPSERT clauses, so an outer `INSERT OR REPLACE` cannot replace history.

The migration is additive and safe to rerun. It backfills every roster member once without recording history; a currently complete profile with no history row gets `basis='baseline'` (unknown date), never a new completion date. The current production Worker works unchanged against the migrated schema, and the new Worker falls back to the old query if the table is missing.

Apply it before deploying the new code, after noting a restore point:

```sh
npx wrangler d1 time-travel info iima-2006-alumni          # note the bookmark
npx wrangler d1 execute iima-2006-alumni --remote --file migrations/0018_completion_summary.sql
npx wrangler d1 execute iima-2006-alumni --remote --command "SELECT count(*) AS members, sum(complete_public) AS complete FROM profile_completion_state"
```

The member count should equal the roster size, and the complete count should equal the number of profiles the current Home logic treats as complete.

To return to the 0017 triggers without restoring the database, drop the new triggers and rerun 0017 (it only recreates missing triggers and inserts baseline rows that do not exist):

```sh
npx wrangler d1 execute iima-2006-alumni --remote --command "DROP TRIGGER IF EXISTS profile_completion_refresh_apply; DROP TRIGGER IF EXISTS completion_summary_profile_fields_insert; DROP TRIGGER IF EXISTS completion_summary_profile_fields_update; DROP TRIGGER IF EXISTS completion_summary_profile_fields_delete; DROP TRIGGER IF EXISTS completion_summary_yearbook_insert; DROP TRIGGER IF EXISTS completion_summary_yearbook_update; DROP TRIGGER IF EXISTS completion_summary_yearbook_delete; DROP TRIGGER IF EXISTS completion_summary_roster_insert; DROP TRIGGER IF EXISTS completion_summary_roster_update; DROP TRIGGER IF EXISTS completion_summary_seeds_insert; DROP TRIGGER IF EXISTS completion_summary_seeds_update; DROP TRIGGER IF EXISTS completion_summary_seeds_delete; DROP TRIGGER IF EXISTS completion_summary_photos_insert; DROP TRIGGER IF EXISTS completion_summary_photos_update; DROP TRIGGER IF EXISTS completion_summary_photos_delete"
npx wrangler d1 execute iima-2006-alumni --remote --file migrations/0017_profile_completion.sql
```

Do this only after rolling the Worker back too; the new Worker reads `profile_completion_state`, which would stop updating.

**Page chrome.** The header avatar and unread count load only when an HTML page is rendered for a signed-in GET (started early when the browser asks for HTML). JSON panels, fragments and actions skip them.

**Memory actions.** Likes, comments, comment edits/deletes, tag accept/remove, unassociate, edit and delete check one authorized, visible post rather than loading the full memory card. A like answers `{liked,likes}` from a single count query. The comments panel reads only comments. Tag-add still loads the full card because it validates photo scope and returns rendered tags.

Deleting a memory asks for confirmation, hides it and shows its author a "Memory deleted" page at the memory's URL with Undo. Delete and undo are recorded in `audit` as `delete-memory` and `undo-delete-memory`; undo works only while the author's deletion is the latest of those and `hide-post`/`restore-post` for that memory, so an admin hide cannot be undone by the author. Undo brings back the photos and comments, and face scanning picks the photos up again in its next batch.

**Profile editor.** With JavaScript, `/profile` saves with `Accept: application/json` and receives `{saved, profile, checks, complete, missing, photos, lifeGenerated, name}`; the editor updates in place and the member stays on the editor with a link to their profile. Without JavaScript the form still redirects to the profile. Then/Now preview URLs carry `&v=` derived from the stored object key, so a replacement is shown at once; existing media cache headers are unchanged.

**Cache invalidation.** `social.js` is versioned in the page (`?v=21`) and cached for five minutes, so browsers pick up the new editor script on their next page load after deploy. No HTML is cached publicly.

**Measuring.** `node tools/perf-bench.mjs [roster] [posts] [runs]` builds an in-memory synthetic roster and reports top-level SQL statements, time and payload per route. It never contacts Cloudflare or production data.

**Shared stylesheet.** The site theme, fonts and navigation styles are served at `/styles/site-<hash>.css`, where the hash is computed from the stylesheet text when the Worker loads. The current URL is cached `public, max-age=31536000, immutable`; any older hashed URL returns current styles with a five-minute cache, so pages rendered just before a deploy are never unstyled. HTML remains `private, no-store`. CSP `style-src` allows `'self'` alongside the existing inline allowance. Sign-in and WhatsApp pages keep their own inline styles.

**Classmates directory.** `/people` renders 30 cards at a time, in the same order as before (published yearbook entry 2, memories by others 2, portrait 1, then name), with the total count above the grid. "Show more classmates" is a keyset link (`after=<rank>-<id>`) that JavaScript turns into an in-place append via `fragment=1`; it works as a plain link without JavaScript. Filters carry into the next page. The "memories by others" set is computed once per request rather than per classmate. `/reunion` still lists every attendee, sorted by catch-up state.

## Performance, part 2: memory cards, photo sizes and browser requests

No migration is needed for this release.

**Memory card tags.** Card tag labels are built from each memory's own subject, person/topic links and accepted tags instead of testing every classmate and topic per card. Results are identical; card queries are roughly 15× cheaper, which matters most on profiles and the gallery (100 cards).

**Photo sizes.** Responsive sizes are still stored in R2 under `variants/webp-v1/<width>/<original key>`. A newly requested size is returned as soon as it is generated and stored afterwards (`waitUntil`). Concurrent requests for the same new size in one isolate share a single transformation. If a size would not be smaller than the original, an empty marker object is stored under `variants/webp-v1-original/<width>/<original key>` (never at the variant key, which older Worker versions would serve as an image) and the original is served from then on, without re-attempting the transformation. Right after upload, memory photos get 480 and 1200 px and profile photos get 96, 256 and 480 px in the background. Originals are never changed or removed by this. Deleting a stored variant or marker is always safe: it is regenerated on the next request. Rolling the Worker back needs no R2 cleanup. Media authorization and cache headers are unchanged.

**Browser requests.** `social.js` (now `?v=24`) routes likes, comments, tags, the comments panel, infinite memory loading, photo uploads, publishing and tag search through one helper with a per-request deadline and readable errors, including a sign-in message when a session has expired. Nothing is retried automatically. Photo uploads and publishing use stable ids, so pressing again after an unconfirmed attempt never duplicates a memory or photo.


## Face tagging

Batchmates who say yes are found in memory photos and tagged automatically. Each photo is sent to a face service
(`face-service/`, InsightFace in a Cloudflare Container), every face's embedding is kept in D1, and faces are compared
with the member's own profile photos (portrait, Then, Now) and their 2006 yearbook portrait. A match scoring 0.35 or
more (`FACE_BAR` in `faces.mjs`) becomes a photo tag with `origin='auto'`. Design and test results:
`docs/superpowers/specs/2026-11-25-face-tagging-design.md`, changed by `2026-11-26-face-tagging-batch-design.md`.

**Modes.** `FACE_TAGGING` is set as a variable on the Worker in the Cloudflare dashboard, not in
`wrangler.toml`; `keep_vars = true` keeps it across deploys, and unset means `off`.
- `off`: nothing is scanned, queued or shown.
- `shadow`: photos are scanned and matched, but nobody is tagged or notified. Admins see the would-be tags at
  `/admin/faces`, lowest scores first.
- `on`: matches become tags, and each person gets one "We found you in N photos" notification per batch.

**Who is matched.** Every member who has uploaded their own profile picture; nobody is asked. Their Then/Now photos
and their approved seed portrait are used as extra reference faces. "Not me" on a photo removes that tag for good and
is the only control.

**The 2006 group** (`docs/superpowers/specs/2026-11-27-face-refs-2006-design.md`). Members without a profile picture
are matched through 2006 photos only while `FACE_TAGGING_2006` (off | shadow | on, set in the dashboard like
`FACE_TAGGING`; unset means off) allows it. It never goes further than `FACE_TAGGING`. Their references are:
- `tagged`: a photo tagged by hand that has exactly one face (80 px or more) and one person tag, such as the Placecom
  album. Tagging someone by hand marks their references for a rebuild.
- `archive`: their face from the iimages 2006 yearbook PDF, imported once into `face_archive` (see below).
- the approved seed portrait.
A match through a `tagged` or `archive` reference needs 0.40 (`FACE_BAR_2006`), not 0.35.
For everyone, a face is matched only to the member it looks most like, and only if it scores at least 0.10
(`FACE_MARGIN`) above the next member. Crowded group photos (30–90 faces) produced many matches just over 0.35 where
another batchmate scored almost as high; in the labelled test photos every right match cleared the next person by 0.17
or more. Someone tagged by hand on a photo still competes for its faces, so their face is not handed to a lookalike.
Every member's references must agree with each other (0.30 or more against at least one other); the ones that don't
are left out and listed under "Reference photos left out" on `/admin/faces`. In shadow, the group's matches are marked
"2006" on that page and **Publish** leaves them alone. Members who cannot be matched see "Add a profile picture to be
found in batch photos" on Home. Anyone no longer eligible (no profile picture, and the 2006 group off) loses their
references and automatic tags at the next batch (Not me and manual tags stay).

**Setting up the 2006 group (once).**
1. After this Worker is deployed: `npx wrangler d1 execute iima-2006-alumni --remote --file migrations/0021_face_refs_2006.sql`.
2. Import the yearbook PDF faces: `npx wrangler d1 execute iima-2006-alumni --remote --file face-archive-2006.sql`.
   That file is kept outside this repository (it holds face data); it was generated offline with the same model and
   pipeline as `face-service/app.py`.
3. Set `FACE_TAGGING_2006=shadow`. After the next batch's finish job, check the "2006" shadow matches and the left-out
   reference photos at `/admin/faces`.
4. Set `FACE_TAGGING_2006=on` and press **Publish**.

**The batch.** Nothing happens when a memory is posted or a profile photo is saved (saving only marks the member's
references for a rebuild). Every 15 minutes (cron `*/15 * * * *`) the Worker:
1. removes the references and automatic tags of anyone no longer eligible;
2. queues photos not yet scanned (and failed ones; see below), up to 500;
3. queues reference rebuilds for eligible members who are new, changed a profile photo or were tagged by hand, up to 100;
4. queues one finish job, delayed 10 minutes: it matches everyone rebuilt in the last hour against every stored
   face, then sends each person one summary notification. Your own uploads are tagged but not counted.
A large album can take longer than 15 minutes to scan, so the next run may queue the same photos or people again; a
job for a photo already scanned, or for someone rebuilt after the job was queued, does nothing. Matches found after a
run's finish job go out with the next run's notifications, so a person can get more than one summary for one album.
With nothing new, a run only reads the database: the container starts only when there are photos or people to do.
**Tags on a whole memory.** When a memory has exactly one photo, a tag on the memory (written about someone, an
@-tag, or an accepted tag) counts as a tag on that photo: it shows in that person's "Photos of you", and, if the photo
has one face and nobody else is tagged, it can be their hand-tagged face reference. Albums are left out, because a tag on
an album does not say which photo. Removing such a photo from "Photos of you" records it as `removed` in `face_matches`
and leaves the memory's tag alone. Existing memory tags are picked up as references by the next **Scan all photos now**.

**Download my photos and videos.** The button at the top of "Photos of you" serves `/photos-of-you.zip`: the originals
of exactly what the signed-in person's gallery shows, streamed from R2 as an ordinary ZIP. Anything they removed is not
in it. Files hold up to 200 items or about 1 GB (videos by their size, each photo counted as 5 MB); a bigger gallery gets
one button per file (`?part=2`). An item whose original is missing is skipped and logged. Code: `gallery-download.mjs`.

**Then-to-now videos.** Some classmates have a short clip that turns their 2006 self into their 2026 self. When R2 holds
`transitions/<roster id>.mp4`, that person's profile shows it in place of the Then / Now pictures, which stay under "Then
and Now photos" below it. The owner also gets it on "Photos of you", on its own and as `iima-2006-then-to-now.mp4` in the
download. `transitions/<roster id>.jpg` is the still shown before it plays. There is no database record: to add or
replace a clip, upload the two objects (H.264 MP4 made with `-movflags +faststart`, `video/mp4`; the still `image/jpeg`); to remove
one, delete them and the profile goes back to Then / Now. Each video also has its own page for signed-in
members, `/people/<roster id>/transition`, and `/transition` is one link to send to everyone: it
opens the reader's own video, after sign-in if needed, or says there is none yet. Code: `transitions.mjs`.

**Photo formats.** The site stores JPEG and PNG. Any other photo (HEIC, WebP, GIF, AVIF, BMP, TIFF) is converted to PNG
in the browser before upload (`photo-client.mjs`, part of `/social.js`), on Share a memory, the album editor and the
profile editor. The format is read from the file's first bytes, and from its extension only when those say nothing, so a
HEIC file named `.jpg` works too. Browsers without a HEIC or TIFF decoder fetch `/photo-decoder.js` (about 0.7 MB, only
when needed), which runs in a browser worker with its own content policy. A PNG over the 15 MB photo limit is made
smaller until it fits, so a 12-megapixel HEIC photo usually ends up at 6 to 9 megapixels. An animated GIF keeps its
first frame. Location and camera details are left behind. The upload carries `source`, the SHA-256 of the chosen file.
On iPhone and iPad the chooser still asks for JPEG and PNG only, because iOS then hands over a full-size JPEG by itself.
To update the decoders, run `tools/build-photo-decoder.mjs` and raise `?v=` in `photo-client.mjs`.
The conversion does not use the Images binding: on 28 Dec 2026 the account's free transformations had run out.

A JPEG may have extra data after the picture (Samsung and Google phones add a motion clip or notes). `cleanPhoto` keeps
the picture and drops the rest; before 28 Dec 2026 it refused such photos with "Choose a JPEG or PNG photo."

**Turning new photos upright.** Just before a memory photo's first face scan, and before a new portrait, Then or Now
photo is first used as a reference, the same container's `/orientation` check looks at it. If it is confident that the photo is
sideways or upside down (`candidate`), and at least two faces agree, a turned copy is stored under the old key plus `-rot90`, `-rot180` or `-rot270`, the
photo is pointed at it, and the faces are read from the copy. Only the orientation tag changes; the picture is not
re-encoded. Uncertain photos (no clear faces) and photos with a
single sideways face (often someone lying down) are left alone, and so are photos scanned before this was added. The original
is kept until the member replaces a profile photo. To put a memory photo back: set `uploads.object_key` to the key without
the `-rot…` ending and delete its `face_scans` row; it is not turned again while the turned copy exists. For a profile photo,
set `profile_fields.value` the same way and set `face_prefs.ref_tried` to NULL. This follows `FACE_TAGGING`: off means no check.

**Scan all photos now** on `/admin/faces` runs the same batch at once, with up to 5,000 photos and reference rebuilds
for everyone who needs one (each 15-minute batch takes 100 people at a time). The finish job re-matches everyone rebuilt
in the last hour, up to 600 per run.

**One-time setup (Arun), in this order.** The order matters: Workers deployed before this one insert into
`photo_tags` without column names, so the migration must come *after* this Worker is live. This Worker works with or
without the migration; until it has run, face tagging stays hidden.
1. Create the queues: `npx wrangler queues create face-jobs` and `npx wrangler queues create face-jobs-dlq`.
2. Merge. The Git integration runs `npx wrangler deploy`, which also builds `face-service/Dockerfile` (pip install
   plus a ~190 MB model download) and rolls out the container. Check the build log for the image step.
3. Back up D1, then add the tables:
   `npx wrangler d1 execute iima-2006-alumni --remote --file migrations/0019_face_tagging.sql`.
4. Set `FACE_TAGGING=shadow` in the dashboard.
5. At `/admin/faces`, press **Scan all photos now** (the next batch would get there too). Check a sample of the
   shadow matches after the finish job has run (40 minutes).
6. Set `FACE_TAGGING=on`, then press **Publish**. Each member gets one "We found you in N photos". From then on the
   3-hour batch does the rest.

If a face job fails (for example while the container is still starting) it is retried; after five tries photos are
marked failed. The batch retries a failed photo, and a member with a profile picture but no usable reference face,
once a day and three times at most (until a profile photo changes), so nothing keeps waking the container. Posting is never affected.
Photos over 15 MB are shrunk to 1600 px with Cloudflare Images before matching. A photo the face service cannot read is
marked skipped and is not retried.

**Staging.** Workers that contain a Durable Object get no preview URLs from `wrangler versions upload`. If the staging
Worker deploys from this `wrangler.toml`, it now needs its own queues too; otherwise leave `FACE_TAGGING` unset there.

**Running costs.** The container (`standard-2`, one vCPU; at most 2 instances, at most 2 jobs at a time) starts when
a batch has work and stops after one idle minute (memory is billed while it runs; the cost is a 10–30 s cold start for the
first photo after a quiet spell). Each container analyses one photo at a time, a few seconds each, which is
within the usage included in Workers Paid for a few thousand photos a month.

**Licence.** The InsightFace `buffalo_l` models are licensed for non-commercial research use; Hari has taken
responsibility for that question. The models are downloaded when the image is built and are never committed.

**Local development.** Run the service with the models unpacked locally:
`cd face-service && FACE_MODELS=/path/to/buffalo_l PORT=8080 python3 app.py`, and start the Worker with
`FACE_SERVICE_URL=http://localhost:8080` and `FACE_TAGGING=shadow` in `.dev.vars`. `wrangler.local.toml` has no queue, so
photos are only scanned locally if you copy the two queue blocks from `wrangler.toml` into it. Tests:
`cd face-service && python3 -m unittest` (add `FACE_MODELS=…` to include the model check).

## Official pictures

`/official-pics` (under **More**) is one big album of everything from the reunion's official photographer, by day, with no
limit on photos or videos. A memory still holds at most 300 photos and 10 videos, so the set is stored as many memories
("Day 1 · Part 3"): those shared by roster member 88 under the topic `reunion-official-pictures`. Nothing else is stored,
so new parts appear by themselves, and photos hidden or removed from a part leave the album too. The day is read from
"Day 1" in a part's title, or in the text of a memory without one.

Home, Memories, the topic page and the gallery show the set as one card with the total, which opens `/official-pics`. The
card is the first part, so likes and comments on it belong to that part. Tags and comments on a photo are on its part's
page, and "Photos of you" works as for any album. Other members' memories under the topic are shown as usual.
Code: `official-pics.mjs`.

## Videos

A memory can hold up to 10 videos (MP4 or MOV, up to 50 MB each) beside its text and photos; Hari set both limits on 28 Dec
2026. One button in the composer chooses photos and videos together. A video over 50 MB, or beyond the tenth, is left out
as soon as it is chosen and named under the button; the other files stay. The server refuses them too. Both limits are in
`video-client.mjs`, and 1 MB is 1024 × 1024 bytes. Videos shared before the limit stay as they are.

A memory's first video is in `memory_videos` and has the media id `video/<memory id>`; the others are in
`memory_more_videos` as `video/<upload id>`. Read them together with `memoryVideos()` in `memory-video.mjs`. The memory
page shows them all, each with its own tags; a card shows the first and says how many there are. If one of several uploads
fails, Publish carries on from there.

The composer sends each video in 5 MB parts to `/compose/video` (an R2 multipart upload), so a dropped connection only repeats a
part and pressing Publish again carries on. The page must stay open: videos are not kept in the saved draft. Before
sending, the browser blanks the place and camera details phones write into the file, as photos already lose theirs. The
video is stored and played as uploaded, never converted, so an HEVC ("high efficiency") file has no picture in browsers
that cannot decode it. Uploads never published are deleted after a week by the 15-minute batch.

**Tagging.** The face batch treats a video as one more item, `video/<id>`. `scanVideo` in `faces.mjs` copies it to
the container in 8 MB pieces and asks for single frames: every 5 seconds if it is shorter than a minute, otherwise 10
spread evenly over it (`frameTimes`; each is the middle of its stretch). The faces from all frames are stored under the
video and matched by the same rules as a photo, so each member is tagged once. Tags can be added, removed or refused with
Not me on the memory page, and count in "Photos of you" and "Who did I hang with?". A video is never used as a reference
face. The frame with the most faces becomes the still shown before it plays, `/media/video/<id>?w=…`; until the
batch has run, a play sign is shown there. Videos already on the site are scanned by the first batch after the deploy.

**Going live.** Run the migration first; it only adds tables:
`npx wrangler d1 execute iima-2006-alumni --remote --file migrations/0045_video_uploads.sql`. Then merge, which also
rebuilds the face container. Without the migration the site works, but choosing a video says it cannot be shared yet.
Several videos in a memory need `migrations/0048_more_memory_videos.sql`, run the same way before the merge; it adds one
table. Without it a memory can hold one video. If the code is ever reverted, keep the table: second and later videos
disappear from the site but nothing is lost.

**Captions.** A video with a row in `video_captions` gets a captions button in the player; captions are on when it is first
played. The words are a WebVTT file in R2 (`captions/<uuid>.vtt`), served at `/media/video/<id>?captions` to whoever may see
the video. To correct them, put a new file at the same key; to remove them, delete the row. The Worker makes no captions:
those of the official reunion videos were made on Hari's Mac. Run `migrations/0049_video_captions.sql` first.

## Untagged crowd photos

From 28 to 30 Dec 2026 the face batch hid photos with 10 or more faces and nobody tagged. Hari had the rule removed on
30 Dec 2026 because it also hid group shots; no photo is hidden this way any more.

Photos it hid stay hidden (`removed_album_photos`) and are listed in `crowd_photos` with state `removed`. An admin sees
them at `/admin/faces`, "Untagged crowd photos taken off"; **Put back** returns one to its album. To put all of them back:
`DELETE FROM removed_album_photos WHERE photo IN (SELECT photo FROM crowd_photos WHERE state='removed'); UPDATE
crowd_photos SET state='kept' WHERE state='removed';`

## Duplicate uploads

A photo or video that is already in a memory batchmates can see is dropped when anyone shares the same file again, and
the member is not told. This applies to new memories and to photos added to an album, not to profile photos, and nothing
already on the site is cleaned up. The check is in `duplicates.mjs` and runs when the memory is published: the dropped
upload's row, file and resized copies are deleted.

- **What is left.** New photos in the same album, and any words, are still published. If nothing is left, no memory is
  made and the page behaves as after any other upload. Two copies of one file in the same album become one.
- **What does not count.** Copies in hidden or deleted memories, photos removed from an album, and unpublished drafts.
- **Photos** are compared by `uploads.digest`, the SHA-256 of the file after `cleanPhoto` has removed its metadata. The
  digest stays that of the first upload when the site turns a photo upright, and `photoDigest` also recognises the turned
  copy, photos stored without their orientation before December 2026, and photos stored with a second picture after
  the first. A page that converts a photo before sending it
  can pass the SHA-256 of the original file as `source`, which is then used instead.
- **Videos** are hashed in 5 MB pieces as they arrive, after the page has blanked the phone details; the hash of those
  hashes is kept in `media_digests`. Changing the piece size would make the stored hashes useless.
- **Older files.** The 15-minute batch works out hashes for yearbook photos and videos that have none.

Only the same file matches. A copy that WhatsApp or an editor has re-saved is a different file.

**Going live.** Run the migration first; it only adds tables:
`npx wrangler d1 execute iima-2006-alumni --remote --file migrations/0046_media_digests.sql`. Then merge. Without the
migration shared photos are still checked, but videos and yearbook photos are not.

## 300-photo album preview

`preview/album-300-editor` is a preview-only release. Use `wrangler.preview.toml` for the isolated `iima-album-preview` Worker, D1 database and R2 bucket. The production config, main branch, database and media are unchanged. This public QA sandbox contains synthetic classmates only; `PREVIEW_DEMO=1` lets visitors try either test account through `/preview-demo`. Never enable that flag on an environment holding real member data. Sign-in email and scheduled face processing are disabled in this sandbox.

Apply migration `0020_album_editing.sql` to the target database before deploying this code. It adds indexed removal markers, active-photo/tag/face views, and an atomic version guard. It neither deletes nor reassigns existing originals or interactions. A removed photo stops appearing in media, profile galleries, tag projections and face jobs. Likes, comments, remaining tags and face IDs retain their original identities. Removed originals and historical tags remain stored; no storage cleanup is performed by album editing.

Owners can edit an uploaded memory's caption/title, append photos, select a cover, reorder with Move earlier/later, and select multiple photos for removal. Imported legacy yearbook photos keep their existing editing behavior. New and edited albums accept 1–300 distinct JPEG/PNG photos, 15 MB per file; text-only memories remain supported. Album editing rejects stale saves and retries of a confirmed save are harmless.

Drafts are scoped to the signed-in member and compose/edit destination in IndexedDB on that device and browser. File blobs are stored once, separately from draft metadata; confirmed uploads are skipped after a retry or reload. Uploads remain three at a time and retain the existing original-quality processing. Browser storage quotas/private modes can prevent persistence; the form then asks the user to keep the page open. Metadata edits preserve the original photo IDs. Publishing clears the local draft and its stored blobs. Gallery images and draft thumbnails load lazily. Large ID lists use one `json_each` parameter instead of exceeding D1's 100-bound-parameter limit; bulk removal uses one SQL statement.

Validation: `node --test` covers the 300/301 boundary, duplicate IDs, ownership, foreign photos, stale edits, retry idempotency, ordering, retained comments/likes/tags/face scans, inaccessible removed media and the version guard. Existing face tests exercise the matching subsystem with synthetic embeddings. Live recognition is not enabled in the sandbox. Before promoting, run browser upload/reload/retry checks on a phone and apply migration 0020 to the production target only with an explicit production release instruction.

## From the 2006 yearbook (profile section)

Each classmate's profile can show their entry from the printed 2006 yearbook (*iimages 2006*): the photo, the heading and
dorm, and the write-up as printed. The data lives only in table `iimages_2006` and R2 under `iimages-2006/photo/`; none of
it is in this repository.

**Going live** (after the code is deployed, from the site repo, with `wrangler` logged in):

1. `npx wrangler d1 execute iima-2006-alumni --remote --file migrations/0022_iimages_2006.sql`
2. `bash "<private bundle>/upload-photos.sh"` — one R2 put per photo (272).
3. `npx wrangler d1 execute iima-2006-alumni --remote --file "<private bundle>/iimages-2006.sql"` (274 upserts).

The private bundle is generated in the yearbook repo by `iimages/site_export.py` into `people/private/iimages-2006/`.
Re-running the import updates text and photos but never touches `hidden`, so owners' choices survive.

**Hiding.** The owner hides or restores their entry from their profile (`/profile`, `action=iimages-hide|iimages-show`).
An admin can do the same from the profile (the small Admin control) or the admin action list, with a reason; both are
written to `audit`. A hidden entry and its photo (`/media/iimages/<id>`) are served only to the owner and admins.
Until migration 0022 has run, profiles simply show no section.

## Who did I hang with? (`/galaxy`)

Design: `docs/superpowers/specs/2026-12-10-who-did-i-hang-with-design.md`.

- **Switch:** `GALAXY` variable: `off` (default when unset), `admin` (admins only), `on` (everyone). Set it in the
  Cloudflare dashboard; `keep_vars = true` keeps it across deploys. No migration and no new binding.
- **Data:** one JSON object in R2 (`MEDIA`) at `galaxy/current.json`, rebuilt by the cron (`*/15`) and by the face
  run's finish job, only when tags, people or portraits changed and the last save is at least 4 minutes old. At
  most 192 writes a day; no D1 writes. CPU per changed run (about 280 people): roughly 0.3 s when only tags changed,
  about 2 s when someone new appears or on the very first run; well inside the cron's limit. Pages reuse a parsed
  copy for up to a minute. Deleting the object is safe: the next run rebuilds it from scratch (the
  layout then starts fresh).
- **Pages:** `/galaxy` (your galaxy), `/galaxy/<id>`, `/galaxy/<id>.json` (one galaxy's spiral, fetched by the map),
  `/galaxy/<a>/with/<b>` (their photos together). All are signed-in only and hidden when `GALAXY` hides them.
- **Admin:** `/admin/faces` has a "Who did I hang with?" section: when it was computed, people, pairs, groups,
  the softmax temperature, who appears in the most top-5 lists, the three N×N CSV downloads
  (`/admin/galaxy.csv?kind=photos|raw|share`) and "Recompute galaxy now".
- **Ranking input:** `GALAXY_INPUT` in `galaxy.mjs` is `raw`. If the top-5 list on the admin page shows one or two
  people at the top of nearly everyone's list only because they are in most photos, change it to `affinity`.
- **Rollout:** deploy with `GALAXY=admin`; press "Recompute galaxy now"; look at a dozen galaxies and the top-5
  list; then set `GALAXY=on`.

## Machate Raho and Spotlight Us

The programme in `agenda.mjs` is a snapshot of the 26–28 December 2026 itinerary checked against the v2 PDF. Update both the programme and download when timings change. Never publish the tracker or its operational columns.

Apply `migrations/0041_spotlight.sql` then `migrations/0042_reunion_events.sql` then `migrations/0043_reunion_launch.sql` and `migrations/0044_poty_prepared.sql` to the target D1 database. Copy these six event files from the isolated preview's R2 prefix `machate-raho-2026/` to the same prefix in the target bucket.

- `machate-raho.webp` is the public mark used at sign-in.
- `spotlight-fitness.webp`, `spotlight-arts.webp`, `spotlight-impact.webp` and `spotlight-passion.webp` are the restricted topic illustrations.
- `agenda-v2.pdf` is the original three-page file served to members at `/reunion/agenda.pdf`.

Keep demo data and preview configuration isolated. The Machate Raho preview uses its own D1 and R2 bindings, a preview invitation and the existing demo switch with `MACHATE_PREVIEW=1`. Production keeps the existing theme preference and normal email sign-in.

### Organiser review and launch

Share `/reunion/review` with the organisers. They use normal sign-in. During review both sections require a row in `reunion_event_access`. Only hosts can see the samples, use POTY host and projector controls, or publish either section. Site administrators have no bypass. The Spotlight CSV requires both host and administrator access.

The four fictional Spotlight examples and populated POTY previews are rendered without inserting data. Changes on the POTY sample screens stay on the device and disappear on reload. Make lasting award list edits at `/poty/host`. All submissions and votes made in the private trial are disposable.

Use **Reset test data & go live** for one section at a time. Check the trial counts and confirm. POTY defaults to host-prepared ballots. Optionally open nominations immediately for active individual and pair awards without preloaded names. The first launch commits the reset and audience change together. Spotlight clears trial lines. POTY clears trial nominations, votes, shortlists, locked figures and results, preserving the edited award list and archived items. The section then appears for signed-in classmates and its review card shows the batch link and WhatsApp share option. The other section does not change.

Keep the launch rows in `reunion_launch` permanently. Each primary key prevents a second reset of that section. The migration alone does not launch either section.

### Running POTY Awards

For the 60-second format, open `/poty/host` and add nominees to each draft. The shortlist needs at least two distinct people or pairs. Host-prepared names are part of the award setup and survive launch. The fictional data on `/poty/demo` never enters the slate. Ask the batch to sign in and keep `/poty` open. Start each vote from the host page. The server stops accepting votes after 60 seconds. The next status check seals the result. Reveal it on cue or restart an empty poll.

To invite nominations from the batch instead, leave the nominee list empty. On `/poty/host` edit, add or archive drafts before opening individual awards or all nomination awards. Opening an award never changes site access. The participants at `/poty` nominate one person or one pair per award and can replace or withdraw the nomination until shortlisting. Reasons are for hosts. Select at least two nominees for a live vote. There is only one live vote at a time. People can change their vote until the timer expires. The host can return an empty poll to shortlisting. Check the sealed result and reveal it separately. Ties share the award.

Open `/poty/stage` on the projector. The stage follows the current vote and latest result, polling every five seconds. It shows turnout and keeps the tally hidden until reveal. The dorm competitions freeze the current confirmed alumni count or share of each dorm when locked. Counts exclude family guests, unknown dorms and the memorial entry. Record the winning T-Nite section from the judges separately.

### Winners on Home

Home opens with one rolling strip of winners (`winners-banner.mjs`) in place of the Spotlight Us, POTY and T-NITE banners. Those pages are unchanged and open by direct link.

- POTY winners are read from awards in the `revealed` phase once POTY is launched. Ties are shown as joint winners. Revealing another award, such as a dorm competition, adds it without a deploy.
- The TNite Wars 2026 placings are typed into `tniteResults` in that file. The section award (`Asli T-Nite Champions`) is left out of the strip to avoid saying it twice.
- The strip can be swiped at any time, has a Pause button, and does not move for people who have reduced motion turned on.

## Dear 2031 · Time capsule

Share https://iima-class-of-2006.in/time-capsule (public prompts, then roster sign-in). No attendance gate.
Each authenticated member can seal once. Drafts exist only in the open tab. Each entry has five optional
answers and up to one 40 MiB attachment. Keep the two buckets private, without expiry or public domains.
No D1 migration. Do not reuse a production binding in preview. Use separate empty R2 buckets for local tests.

Each submission is an ordinary ZIP at letters/{numeric-roster-id}.zip in the private
iima-2006-capsules bucket. The ZIP contains Dear-2031.txt in UTF-8 and optionally
attachment.<extension>. No recovery key or special software is required. The site
only displays a receipt after submission. Anyone with direct storage access can read
the files, so restrict bucket access to organisers responsible for the archive.

The first submission wins. A second copy is stored in iima-2006-capsules-backup.
A repeat visit repairs an interrupted backup. Neither bucket should have a public
domain or an expiry policy. Retain the roster ID mapping for the 2031 reunion.
There is no automatic distribution or publication.
