import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture,body} from './fixture.mjs';

test('light mode also lights the shared masthead and Home campus banner without altering the dark photo treatment',async()=>{
  const {call,session}=fixture();
  const cookie=await session(1,'ace1');
  const home=await body(await call('/',cookie+'; theme=light'));
  assert.match(home,/<html lang="en" data-theme="light"/);
  assert.match(home,/<header class="bar">/);
  assert.match(home,/<section class="campus-hero">/);
  const url=home.match(/href="(\/styles\/site-[a-z0-9]+\.css)"/)[1];
  const people=await body(await call('/people',cookie+'; theme=light'));
  assert.match(people,/<html lang="en" data-theme="light"/);
  assert.match(people,/<header class="bar">/);
  assert.ok(people.includes(url));
  const css=await body(await call(url));
  assert.match(css,/:root\[data-theme=light\] \.bar[^\n]*\.nav-more-panel[^\n]*background-color:var\(--paper\)/);
  assert.match(css,/:root\[data-theme=light\] \.alumni-home \.campus-hero\{[^}]*linear-gradient\(90deg,#faf5e9ff[^}]*arches\.webp/);
  assert.match(css,/:root\[data-theme=light\] \.alumni-home \.campus-hero\{[^}]*linear-gradient\(180deg,#faf5e9fa[^}]*arches\.webp/);
  assert.match(css,/\.alumni-home \.campus-hero\{position:relative;background-image:linear-gradient\(90deg,#082133f0/);
});
