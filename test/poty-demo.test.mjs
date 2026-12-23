import test from 'node:test';
import assert from 'node:assert/strict';
import {potyDemo,demoSummary,demoSource} from '../poty-demo.mjs';
import {potyDemoClient,potyClient} from '../poty-client.mjs';
import {potyPage} from '../poty-view.mjs';

const page=step=>potyDemo(new URL('https://example.test/poty/demo?step='+step));

test('each POTY sample opens populated and its forms are inert without scripting',()=>{
  for(const [step,expected] of Object.entries({
    draft:'Open nominations',nominate:'Change nomination',host:'17 nominations',shortlist:'Open sample vote',
    vote:demoSummary.votes+' votes cast',sealed:'The result is sealed',reveal:'28 votes',stage:'class="py-champ">'+demoSummary.names[0]
  })){
    const html=page(step);
    assert.ok(html.includes(expected),step);
    assert.doesNotMatch(html,/\/poty\/(action|state|client.js)|&amp;amp;id=/);
    for(const [tag] of html.matchAll(/<form [^>]+>/g))assert.match(tag,/method="dialog" action="\/poty\/demo"/);
  }
  assert.doesNotMatch(page('sealed'),/28 votes|class="py-medal"/);
  assert.doesNotMatch(potyDemoClient,/fetch\(|\/poty\/state/);
  assert.ok(!potyClient.includes(demoSummary.names[0]));
});

test('sample votes stay local and can be replaced without counting twice',()=>{
  const start=()=>Function('root','return '+demoSource)({dataset:{demo:'vote'}});
  const session=start();
  for(const key of ['1','2']){
    session.submit(new URLSearchParams({action:'vote',id:'1',key}));
    assert.ok(session.html().includes((demoSummary.votes+1)+' votes cast'));
  }
  session.navigate(new URL('https://example.test/poty/demo?view=host&id=1'));
  session.submit(new URLSearchParams({action:'phase',id:'1',next:'closed'}));
  assert.match(session.html(),/20 votes/);
  assert.ok(start().html().includes(demoSummary.votes+' votes cast'));
});

test('published POTY controls specify the batch audience and omit preview links',()=>{
  const html=potyPage({live:true,view:'host',host:true,groups:['Test'],awards:[{id:1,group:'Test',kind:'single',phase:'draft'}]});
  assert.doesNotMatch(html,/\/poty\/demo|five organisers/);
  assert.ok(html.includes('name="audience" value="batch"'));
  assert.equal(html.match(/<form /g).length,html.match(/name="audience" value="batch"/g).length);
});
