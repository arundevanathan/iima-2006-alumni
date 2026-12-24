import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agenda, renderAgenda } from '../agenda.mjs';
import { escape } from '../views.mjs';

test('the reunion agenda includes each of the 35 published events', () => {
  assert.deepEqual(agenda.map(day => day.date), ['2026-12-26', '2026-12-27', '2026-12-28']);
  assert.deepEqual(agenda.map(day => 1 + day.main.length + day.parallel.length), [12, 20, 3]);
  assert.deepEqual(agenda.map(day => day.parallel.length), [2, 4, 0]);
  assert.deepEqual(agenda.map(day => day.tapri.slice(0, 2)), [
    ['13:00', 'wee hours'], ['08:00', 'wee hours'], ['07:00', '11:00'],
  ]);
  for (const day of agenda) {
    for (const [start, end, title, tagline, venue, audience] of [day.tapri, ...day.main, ...day.parallel]) {
      assert.match(start, /^(?:[01]\d|2[0-3]):[0-5]\d$/);
      assert.match(end, /^(?:(?:[01]\d|2[0-3]):[0-5]\d|wee hours)?$/);
      assert.ok(title && tagline && venue && audience);
    }
  }
  assert.deepEqual(agenda[1].parallel.map(([start, end, , , venue, audience]) => [start, end, venue, audience]), [
    ['11:30', '17:30', 'Jaigarh Lawns', 'Spouses'],
    ['11:30', '17:30', 'Jaigarh Lawns', 'All kids'],
    ['11:30', '17:00', 'Samwaad Rooms', 'Kids < 10'],
    ['11:30', '17:00', 'Samwaad Rooms', 'Kids 10+'],
  ]);
});

test('the agenda renders times, audience, download, and session links', () => {
  assert.doesNotMatch(renderAgenda(escape),/href="\/(?:spotlight|poty)"/);
  const html = renderAgenda(escape,{events:true});
  assert.match(html,/href="\/poty"/);
  assert.equal(html.match(/class="agenda-event"/g)?.length, 35);
  assert.match(html, /class="agenda-days">\s*<details>/);
  assert.match(html, /<a class="agenda-pdf" href="\/reunion\/agenda.pdf" download>/);
  assert.match(html, /<a href="\/spotlight">Spotlight Us<\/a>/);
  assert.match(html, /<time datetime="11:45">11:45 am<\/time>–<time datetime="12:45">12:45 pm<\/time>/);
  assert.match(html, /<time datetime="22:00">10:00 pm<\/time>–<time datetime="00:00">midnight<\/time>/);
  assert.match(html, /<time datetime="12:00">12:00 pm<\/time><\/div>\s*<div class="agenda-event">\s*<div class="agenda-event-name"><strong>Check-out<\/strong>/);
  assert.match(html, /Kids &lt; 10/);
  assert.doesNotMatch(html, /href="\/tnite#tn-volunteer"/);
  assert.match(renderAgenda(escape, {canVolunteer:true}), /href="\/tnite#tn-volunteer"/);
});
