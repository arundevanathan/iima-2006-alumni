import test from 'node:test';
import assert from 'node:assert/strict';
import {potyDemo,demoSummary,demoSource} from '../poty-demo.mjs';
import {potyDemoClient,potyClient} from '../poty-client.mjs';
import {potyPage} from '../poty-view.mjs';

const page=step=>potyDemo(new URL('https://example.test/poty/demo?step='+step));

test('each POTY sample opens populated and its forms are inert without scripting',()=>{
  for(const [step,expected] of Object.entries({
    draft:'Open nominations',nominate:'Change nomination',host:'17 nominations',shortlist:'Start 60-second vote',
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

test('a draft can use host-prepared pairs or nominations, with one timer across roles',()=>{
  const award={id:1,group:'Test',title:'Test',kind:'pair',phase:'draft',prepared:[],version:1};
  const render=(view='host')=>potyPage({view,host:true,groups:['Test'],awards:[award],focus:1});
  assert.match(render(),/name="second"/);
  assert.match(render(),/value="openAll"/);
  award.prepared.push({key:'1:2',label:'A & B'});
  assert.match(render(),/value="unprepare"/);
  assert.doesNotMatch(render(),/value="(openAll|nominations|start)"/);
  award.prepared.push({key:'1:3',label:'A & C'});
  assert.match(render(),/value="start"/);
  assert.match(render(),/Organiser trial/);
  Object.assign(award,{phase:'voting',remaining:42,total:1,candidates:award.prepared});
  for(const view of ['host','stage','play']){
    assert.match(render(view),/<span data-countdown>42<\/span>/);
    assert.doesNotMatch(render(view),/Close voting|Cancel empty vote/);
  }
  Object.assign(award,{phase:'closed',total:0});
  assert.match(render(),/Restart 60-second vote/);
  assert.doesNotMatch(render(),/Reveal winner|data-countdown/);
});

test('sample vote expires from a preset, a shortlist or a host-prepared draft',()=>{
  for(const demo of ['draft','shortlist','vote']){
    const session=Function('root','return '+demoSource)({dataset:{demo}});
    const send=values=>session.submit(new URLSearchParams('id=1&'+values));
    if(demo==='draft'){
      send('action=prepare&first=1');
      send('action=prepare&first=2');
      send('action=start');
    }
    if(demo==='shortlist')send('action=phase&next=voting&pick=1&pick=2');
    assert.match(session.html(),/<span data-countdown>60<\/span>/);
    session.navigate(new URL('https://example.test/poty/demo?view=stage'));
    assert.ok(session.expire());
    assert.match(session.html(),/Result sealed/);
    assert.doesNotMatch(session.html(),/data-countdown/);
    assert.ok(!session.expire());
  }
});


test('the real projector keeps individual scores sealed until a host reveals them',()=>{
  const ballot={id:1,kind:'pair',title:'Best pair',description:'Two friends',total:27,remaining:42,
    candidates:[{key:'1:2',label:'A & B',votes:20,winner:true},{key:'group:Test',label:'Test',votes:7}]};
  const show=phase=>potyPage({live:true,view:'stage',host:true,stagePhotos:{1:'/media/portrait/1?w=480',2:'/media/seed/2?w=480'},awards:[{...ballot,phase}],focus:1});
  assert.match(show('early'),/Scan to vote/);
  assert.match(show('voting'),/27 votes cast/);
  assert.match(show('voting'),/data-countdown>42/);
  assert.match(show('voting'),/media\/portrait\/1/);
  assert.match(show('voting'),/media\/seed\/2/);
  for(const phase of ['voting','closed']){
    assert.doesNotMatch(show(phase),/class="ps-chart|class="ps-finale|20 votes|data-replay/);
  }
  assert.match(show('revealed'),/class="ps-chart/);
  assert.match(show('revealed'),/20 votes/);
  assert.match(show('revealed'),/data-replay/);
  ballot.candidates[1].winner=true;
  assert.match(show('revealed'),/Joint winners/);
});
