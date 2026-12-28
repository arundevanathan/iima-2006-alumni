// Browser code that turns a photo that is neither JPEG nor PNG into a PNG before upload, placed in /social.js by
// social.mjs. Kept as text, like the rest of that script, because the deploy step rewrites real functions in ways that
// break outside the Worker.
export const photoScript = String.raw`
const PHOTO_LIMIT = 15 * 1024 * 1024, PHOTO_SOURCE_LIMIT = 60 * 1024 * 1024;

// What the file really is, from its first bytes; the extension only decides when those say nothing.
async function photoKind(file) {
  const bytes = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const text = String.fromCharCode(...bytes), starts = (...values) => values.every((value, i) => bytes[i] === value);
  if (starts(255, 216)) return 'jpeg';
  if (starts(137, 80, 78, 71, 13, 10, 26, 10)) return 'png';
  if (text.startsWith('GIF8')) return 'gif';
  if (text.startsWith('RIFF') && text.slice(8, 12) === 'WEBP') return 'webp';
  if (starts(73, 73, 42, 0) || starts(77, 77, 0, 42)) return 'tiff';
  if (text.slice(4, 8) === 'ftyp') {
    const brand = text.slice(8, 12);
    if (brand.startsWith('avi')) return 'avif';
    return /^(he[a-z][a-z]|mif1|msf1)$/.test(brand) ? 'heic' : 'video';
  }
  if (text.startsWith('BM')) return 'bmp';
  const extension = /[.]([a-z0-9]+)$/i.exec(file.name || '')?.[1].toLowerCase() || '';
  return {heif: 'heic', hif: 'heic', tif: 'tiff', jpg: 'jpeg', mov: 'video', mp4: 'video', m4v: 'video'}[extension] || extension;
}

// HEIC and TIFF where the browser has no decoder of its own: a worker script fetched only when it is needed.
function decodePhoto(kind, bytes) {
  return new Promise((resolve, reject) => {
    const worker = new Worker('/photo-decoder.js?v=1');
    const finish = (settle, value) => { clearTimeout(timer); worker.terminate(); settle(value); };
    const timer = setTimeout(() => finish(reject, new Error('Timed out')), 90000);
    worker.onerror = () => finish(reject, new Error('Could not start'));
    worker.onmessage = ({data}) => data.error ? finish(reject, new Error(data.error)) : finish(resolve, data);
    worker.postMessage({kind, bytes}, [bytes.buffer]);
  });
}

// A canvas showing the photo the right way up.
async function drawPhoto(file, kind) {
  const canvas = document.createElement('canvas'), context = canvas.getContext('2d');
  let bitmap = await createImageBitmap(file).catch(() => null), orientation = 1;
  if (!bitmap) {
    if (kind !== 'heic' && kind !== 'tiff') throw new Error('Unreadable');
    const picture = await decodePhoto(kind, new Uint8Array(await file.arrayBuffer()));
    bitmap = await createImageBitmap(new ImageData(picture.pixels, picture.width, picture.height));
    orientation = picture.orientation || 1;
  }
  const {width: w, height: h} = bitmap, turned = orientation > 4;
  canvas.width = turned ? h : w; canvas.height = turned ? w : h;
  const move = {2: [-1, 0, 0, 1, w, 0], 3: [-1, 0, 0, -1, w, h], 4: [1, 0, 0, -1, 0, h], 5: [0, 1, 1, 0, 0, 0],
    6: [0, 1, -1, 0, h, 0], 7: [0, -1, -1, 0, h, w], 8: [0, -1, 1, 0, 0, w]}[orientation];
  if (move) context.setTransform(...move);
  context.drawImage(bitmap, 0, 0);
  bitmap.close();
  return canvas;
}

const canvasPng = canvas => new Promise((resolve, reject) =>
  canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not save as PNG')), 'image/png'));

// Returns {file, source}. JPEG and PNG come back untouched, without source. Anything else is drawn afresh and saved as
// PNG, which also leaves its location and camera details behind; source is the SHA-256 of the file that was chosen, so
// the same photo can be recognised however it was converted.
async function uploadablePhoto(file) {
  const kind = await photoKind(file), name = file.name || 'This file';
  if (kind === 'video') throw new Error(name + ' is a video. Videos can be added in Share a memory.');
  if (kind === 'jpeg' || kind === 'png') {
    if (file.size > PHOTO_LIMIT) throw new Error(name + ' is over 15 MB. Each photo must be 15 MB or smaller.');
    return {file};
  }
  if (file.size > PHOTO_SOURCE_LIMIT) throw new Error(name + ' is too large to convert. Choose a file up to 60 MB.');
  try {
    let canvas = await drawPhoto(file, kind), png = await canvasPng(canvas);
    // PNG is far larger than HEIC. A copy over the limit is made smaller, never refused.
    while (png.size > PHOTO_LIMIT) {
      const scale = Math.min(0.95, Math.sqrt(PHOTO_LIMIT / png.size) * 0.98), smaller = document.createElement('canvas');
      smaller.width = Math.round(canvas.width * scale); smaller.height = Math.round(canvas.height * scale);
      const context = smaller.getContext('2d');
      context.imageSmoothingQuality = 'high';
      context.drawImage(canvas, 0, 0, smaller.width, smaller.height);
      canvas.width = 0; canvas = smaller; png = await canvasPng(canvas);
    }
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()));
    return {file: new File([png], name.replace(/[.][a-z0-9]+$/i, '') + '.png', {type: 'image/png'}),
      source: Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('')};
  } catch {
    throw new Error(name + (kind ? ' (' + kind.toUpperCase() + ')' : '') + ' could not be converted to PNG on this device. Save it as JPEG or PNG and add it again.');
  }
}

// The file chooser offers every photo format, except on iPhone and iPad: there, asking for JPEG and PNG only makes iOS
// hand over a full-size JPEG copy of each HEIC photo, which is quicker and smaller than converting it here.
function offerAllPhotos(root) {
  if (/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)) return;
  const usual = 'image/jpeg,image/png';
  for (const input of root.querySelectorAll('input[type=file][accept^="' + usual + '"]')) input.accept = 'image/*,.heic,.heif,.hif,.avif,.webp,.tif,.tiff,.bmp' + input.accept.slice(usual.length);
}
`;
