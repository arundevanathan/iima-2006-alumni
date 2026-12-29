// "Then to now" videos: one short clip per classmate, turning their 2006 self into their 2026 self (docs/operations.md,
// "Then-to-now videos"). They live only in R2, under these keys; a member has one when the video object exists.
export const transitionKeys = member => ({video: 'transitions/' + Number(member) + '.mp4', poster: 'transitions/' + Number(member) + '.jpg'});

// {member, object_key, byte_length, poster}, or null. A storage problem must not take the profile down with it.
export async function transitionOf(bucket, member) {
  const keys = transitionKeys(member);
  try {
    const object = await bucket.head(keys.video);
    return object?.size ? {member: Number(member), object_key: keys.video, byte_length: object.size, poster: keys.poster} : null;
  } catch { return null; }
}

// Plays by itself once on a profile (social.mjs), and rests on the 2026 picture.
export const transitionPlayer = member => `<video class="transition-video" data-transition src="/media/transition/${Number(member)}" poster="/media/transition/${Number(member)}?w=768" width="720" height="720" controls muted playsinline preload="metadata" aria-label="Then to now video, 2006 to 2026"></video>`;
