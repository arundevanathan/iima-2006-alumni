// Browser code for sharing a video, placed in /social.js by social.mjs. Kept as text, like the rest of that script,
// because the deploy step rewrites real functions in ways that break outside the Worker.
// These two limits hold here and on the server (memory-video.mjs). 1 MB is 1024 * 1024 bytes, as for photos.
export const VIDEO_LIMIT_MB = 50, VIDEOS_PER_MEMORY = 10;
export const videoScript = String.raw`
const VIDEO_LIMIT_MB = ${VIDEO_LIMIT_MB}, VIDEOS_PER_MEMORY = ${VIDEOS_PER_MEMORY};

// Split what was chosen in the one file picker into photos and videos, leaving out videos that cannot be shared.
// "have" is how many videos the memory holds already; problems says what was left out, by name.
async function sortMedia(files, have) {
  const photos = [], videos = [], large = [], strange = [], extra = [];
  for (const file of files) {
    const kind = await photoKind(file).catch(() => '');
    if (kind !== 'video' && !(file.type || '').startsWith('video/')) photos.push(file);
    else if (file.size > VIDEO_LIMIT_MB * 1024 * 1024) large.push(file.name);
    else if (kind !== 'video') strange.push(file.name);
    else if (have + videos.length >= VIDEOS_PER_MEMORY) extra.push(file.name);
    else videos.push(file);
  }
  const say = (names, one, many) => names.length ? [(names.length > 4 ? names.slice(0, 3).join(', ') + ' and ' + (names.length - 3) + ' more'
    : names.join(', ').replace(/, ([^,]*)$/, ' and $1')) + ' ' + (names.length === 1 ? one : many)] : [];
  return {photos, videos, problems: [
    ...say(large, 'is over ' + VIDEO_LIMIT_MB + ' MB, so it was not added.', 'are over ' + VIDEO_LIMIT_MB + ' MB, so they were not added.'),
    ...say(strange, 'is not an MP4 or MOV video, so it was not added.', 'are not MP4 or MOV videos, so they were not added.'),
    ...say(extra, 'was not added: a memory can hold up to ' + VIDEOS_PER_MEMORY + ' videos.', 'were not added: a memory can hold up to ' + VIDEOS_PER_MEMORY + ' videos.'),
  ]};
}

// Phones write where a video was filmed into it. Photos lose that when they are uploaded; so do videos. The details sit
// in 'udta' and 'meta' boxes inside 'moov'. Each is turned into an empty 'free' box of the same size, so nothing else in
// the file moves. Returns the file, or a Blob with those boxes blanked.
async function withoutLocation(file) {
  const boxes = async (start, end) => {
    const found = [];
    while (start + 8 <= end) {
      const head = new DataView(await file.slice(start, start + 16).arrayBuffer());
      let size = head.getUint32(0), header = 8;
      const type = String.fromCharCode(head.getUint8(4), head.getUint8(5), head.getUint8(6), head.getUint8(7));
      if (size === 1 && head.byteLength === 16) { size = Number(head.getBigUint64(8)); header = 16; }
      if (size === 0) size = end - start;
      if (size < header || start + size > end) break;
      found.push({type, start, size, header});
      start += size;
    }
    return found;
  };
  const blank = [];
  for (const moov of (await boxes(0, file.size)).filter(box => box.type === 'moov')) {
    const inside = await boxes(moov.start + moov.header, moov.start + moov.size);
    for (const track of inside.filter(box => box.type === 'trak')) inside.push(...await boxes(track.start + track.header, track.start + track.size));
    blank.push(...inside.filter(box => box.type === 'udta' || box.type === 'meta'));
  }
  if (!blank.length) return file;
  blank.sort((a, b) => a.start - b.start);
  const pieces = [];
  let at = 0;
  for (const box of blank) {
    pieces.push(file.slice(at, box.start + 4), 'free');
    if (box.header === 16) pieces.push(file.slice(box.start + 8, box.start + 16));
    pieces.push(new Uint8Array(box.size - box.header));
    at = box.start + box.size;
  }
  return new Blob([...pieces, file.slice(at)]);
}

// Send a video in parts, two at a time. The server remembers the parts it has, so pressing Publish again carries on.
async function sendVideo(video, request, progress, wait = ms => new Promise(resolve => setTimeout(resolve, ms))) {
  const file = video.clean ||= await withoutLocation(video.file);
  const start = new FormData();
  start.set('id', video.id); start.set('size', String(file.size));
  const {partSize, parts, ready} = await request('/compose/video', {method: 'POST', body: start});
  if (ready) return;
  const total = Math.ceil(file.size / partSize), have = new Set(parts), todo = [];
  for (let n = 1; n <= total; n++) if (!have.has(n)) todo.push(n);
  let done = have.size;
  progress(done / total);
  const worker = async () => {
    for (let n = todo.shift(); n; n = todo.shift()) {
      for (let attempt = 1; ; attempt++) {
        try {
          await request('/compose/video/part?id=' + encodeURIComponent(video.id) + '&part=' + n,
            {method: 'POST', body: file.slice((n - 1) * partSize, n * partSize), timeout: 180000});
          break;
        } catch (error) {
          if (attempt === 5 || error.kind !== 'network') { todo.length = 0; throw error; }
          await wait(2000 * attempt);
        }
      }
      progress(++done / total);
    }
  };
  const results = await Promise.allSettled([worker(), worker()]);
  const failed = results.find(result => result.status === 'rejected');
  if (failed) throw failed.reason;
  const finish = new FormData(); finish.set('id', video.id);
  await request('/compose/video/finish', {method: 'POST', body: finish, timeout: 60000});
}
`;
