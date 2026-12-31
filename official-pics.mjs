// The reunion's official pictures as one big album (docs/operations.md, "Official pictures"): the page /official-pics,
// and one card on Home, Memories, the topic page and the gallery. An album holds up to 300 photos, so the set is stored
// as many memories ("parts"), which members only meet when they open one photo's tags and comments. Nothing is stored for
// this: new parts, hidden photos and removed photos follow by themselves.
export const OFFICIAL_TOPIC = 'reunion-official-pictures', OFFICIAL_TITLE = 'Reunion Official Pictures';
// Any member can put a memory under a topic, so only the memories of the member who shares the official set count.
export const OFFICIAL_AUTHOR = 88;

const dayOf = text => Number(/\bDay (\d+)\b/i.exec(text || '')?.[1]) || 0;
const partOf = text => Number(/\bPart (\d+)\b/i.exec(text || '')?.[1]) || 0;
const officialSQL = visible => `p.author=${OFFICIAL_AUTHOR} AND ${visible} AND EXISTS(SELECT 1 FROM memory_about o JOIN topics ot ON ot.id=o.target
    WHERE o.post=p.id AND o.kind='topic' AND o.target='${OFFICIAL_TOPIC}' AND ot.hidden=0)`;
// Days in order, anything without a day last; then parts in order.
const inOrder = (a, b) => (a.day || 99) - (b.day || 99) || (a.part || 99) - (b.part || 99) || a.created - b.created;

// all: (query, ...args) => rows. visible: the worker's condition on posts p. videos: from memoryVideos(db).
export async function officialAlbum(all, visible, videos) {
  const mine = officialSQL(visible);
  const [posts, photos, clips] = await Promise.all([
    all(`SELECT p.id,p.body,p.created,m.title,m.photo_order FROM posts p LEFT JOIN memory_albums m ON m.post=p.id WHERE ${mine}`),
    all(`SELECT a.id,a.post FROM active_uploads a JOIN posts p ON p.id=a.post WHERE ${mine}`),
    all(`SELECT v.id,v.label,v.post,v.poster IS NOT NULL AS poster,v.captions FROM ${videos} v JOIN posts p ON p.id=v.post WHERE ${mine} ORDER BY v.post,v.position`),
  ]);
  const parts = posts.map(post => ({id: post.id, created: post.created, photos: [], videos: [], day: dayOf(post.title) || dayOf(post.body),
    part: partOf(post.title), order: new Map(JSON.parse(post.photo_order || '[]').map((id, at) => [id, at]))})).sort(inOrder);
  const byId = new Map(parts.map(part => [part.id, part]));
  for (const photo of photos) byId.get(photo.post)?.photos.push(photo.id);
  for (const clip of clips) byId.get(clip.post)?.videos.push(clip);
  const place = (part, id) => part.order.get(id) ?? Infinity;
  for (const part of parts) part.photos.sort((a, b) => place(part, a) - place(part, b) || (a < b ? -1 : 1));
  const days = [...new Set(parts.map(part => part.day))].map(day => {
    const own = parts.filter(part => part.day === day);
    return {day, photos: own.flatMap(part => part.photos.map(id => ({id, post: part.id}))), videos: own.flatMap(part => part.videos)};
  });
  return days.filter(day => day.photos.length || day.videos.length);
}

// For lists of memories: the part that stands for the whole album (the first, so its likes and comments stay put), the
// parts to leave out, and the size of the album. Cheap when there is no official album.
export async function officialCard(all, visible, videos) {
  const mine = officialSQL(visible);
  const parts = (await all(`SELECT p.id,p.body,p.created,m.title,(SELECT count(*) FROM active_uploads a WHERE a.post=p.id) AS photos FROM posts p
    LEFT JOIN memory_albums m ON m.post=p.id WHERE ${mine}`))
    .map(row => ({...row, day: dayOf(row.title) || dayOf(row.body), part: partOf(row.title)})).sort(inOrder);
  const lead = parts.find(part => part.photos > 1);
  if (!lead) return {lead: null, rest: [], photos: 0, videos: 0};
  return {lead: lead.id, rest: parts.filter(part => part !== lead).map(part => part.id), photos: parts.reduce((n, part) => n + part.photos, 0),
    videos: (await all(`SELECT count(*) AS n FROM ${videos} v JOIN posts p ON p.id=v.post WHERE ${mine}`))[0].n};
}
// The card itself: the first part under the album's name and size, opening /official-pics.
export const asOfficialAlbum = (rows, card) => rows.filter(row => !card.rest.includes(row.id)).map(row => row.id !== card.lead ? row
  : {...row, album_title: OFFICIAL_TITLE, album_href: '/official-pics', album_total: card.photos, album_videos: card.videos, videos: '[]', body: 'Shared a photo.'});
