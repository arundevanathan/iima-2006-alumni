import assert from 'node:assert/strict';
import test from 'node:test';
import {fixture,body} from './fixture.mjs';

async function setup(){
  const f=fixture();
  f.env.ACCESS_MODE='batch';
  f.sqlite.exec(`ALTER TABLE fundraising_pledges ADD COLUMN payment_clicked_at INTEGER;
    INSERT INTO roster VALUES (44,'Arun Devanathan','D1',''),(161,'Champi','D4',''),(240,'Sujay Shah','D2',''),(251,'Syeda Tahseen Quadri','D3','');
    INSERT INTO members(id,role) VALUES(44,'admin'),(161,'member'),(240,'member'),(251,'admin');
    INSERT INTO reminder_contacts VALUES(44,'owner@example.test'),(240,'committee@example.test');
  `);
  const [owner,champi,sujay,tahseen,otherAdmin,ordinary]=await Promise.all([44,161,240,251,1,2].map(n=>f.session(n,'a123'+n)));
  return {...f,owner,champi,sujay,tahseen,otherAdmin,ordinary};
}
const values=(overrides={})=>({cause:'iima',amount:'5000',recognition:'anonymous',revision:'',action:'save',...overrides});
const location=r=>r.headers.get('Location');
const revision=(db,member=44,cause='iima')=>db.prepare('SELECT revision FROM fundraising_pledges WHERE member=? AND cause=?').get(member,cause)?.revision;

test('fundraising is listed for signed-in classmates; only the four named accounts can see the ledger',async()=>{
  const {call,owner,champi,sujay,tahseen,ordinary,otherAdmin,sqlite}=await setup();
  assert.equal(location(await call('/fundraising')),'/signin?next=%2Ffundraising');
  assert.doesNotMatch(await body(await call('/')),/class="giving-teaser"|href="\/fundraising"/);
  assert.equal((await call('/fundraising',owner)).headers.get('Cache-Control'),'private, no-store');
  for(const cookie of [ordinary,otherAdmin]){
    for(const url of ['/fundraising/admin','/fundraising/admin/pledges.xlsx','/fundraising/missing']){
      assert.equal((await call(url,cookie)).status,404);
      assert.equal((await call(url,cookie,values())).status,404);
    }
    assert.doesNotMatch(await body(await call('/fundraising',cookie)),/id="fundraising-admin"|Download Excel/);
    assert.equal((await call('/fundraising/pledge',cookie)).status,404);

  }
  for(const cookie of [owner,champi,sujay,tahseen,ordinary,otherAdmin]){
    const page=await body(await call('/fundraising',cookie));
    assert.doesNotMatch(page,/Pledged, not collected|No payment is taken here|Both options count toward the group total/);
    assert.match(page,/<h3>Make a pledge for IIM Ahmedabad<\/h3>/);
    assert.match(page,/<h3>Make a pledge for Sharanya Earth Foundation<\/h3>/);
    assert.match(page,/<span class="giving-amount"><strong>₹0<\/strong> <small>pledged<\/small><\/span><small class="giving-target">₹1 crore target<\/small>/);
    assert.match(page,/Sujay and Champi will use these details to follow up/);
    assert.doesNotMatch(page,/Arun, Tahseen and Sujay/);
    assert.match(page,/₹1 crore target/);assert.match(page,/₹25 lakh target/);
    const home=await body(await call('/',cookie));
    assert.match(home,/class="giving-teaser" href="\/fundraising"/);
    assert.match(home,/Let’s give back together/);
    assert.doesNotMatch(home,/Two causes|Batch-wide initiative/);
    assert.match(page,/A pledge of any size is welcome/);
    for(const path of ['/','/people','/reunion']){
      const html=await body(await call(path,cookie));
      const desktop=html.split('<div class="desktop-menu">')[1]?.split('<details class="nav-more">')[0];
      const mobile=html.split('aria-label="Mobile navigation">')[1]?.split('</nav>')[0]?.split('<details class="nav-more">');
      const order=part=>[...part.matchAll(/<a[^>]* href="([^"]+)"|<a href="([^"]+)"/g)].map(m=>m[1]||m[2]);
      for(const part of [desktop,mobile[0]])assert.deepEqual(order(part),['/','/fundraising','/memories','/people']);
      for(const more of [mobile[1],html.split('<div class="desktop-menu">')[1].split('<details class="nav-more">')[1].split('</details>')[0]])assert.doesNotMatch(more,/\/fundraising/);
    }
  }
  assert.match(await body(await call('/fundraising/admin',owner)),/Download Excel/);
  assert.match(await body(await call('/fundraising/admin',champi)),/Download Excel/);
  assert.match(await body(await call('/fundraising/admin',sujay)),/No pledges yet/);
  assert.match(await body(await call('/fundraising/admin',tahseen)),/No pledges yet/);
  assert.equal(sqlite.prepare('SELECT count(*) AS total FROM fundraising_pledges').get().total,0);
});
test('signed-in members can pledge both causes, edit and withdraw; amounts sum per cause and identities do not appear on the pledge page',async()=>{
  const {call,owner,sujay,sqlite}=await setup();
  assert.match(location(await call('/fundraising/pledge',owner,values())),/result=saved/);
  const run=await call('/fundraising/pledge',owner,values({cause:'sharanya',amount:'2000',preference:'',recognition:'credit'}));
  assert.match(location(run),/result=saved/);
  assert.match(await body(await call(location(run),owner)),/Complete payment for Sharanya/);
  assert.match(location(await call('/fundraising/pledge',sujay,values({amount:'16000'}))),/result=saved/);
  assert.match(location(await call('/fundraising/pledge',owner,values({amount:'9999'}))),/result=stale/);
  const peerView=await body(await call('/fundraising',sujay));
  assert.match(peerView,/₹21,000/);assert.match(peerView,/₹2,000/);
  assert.doesNotMatch(peerView.split('id="fundraising-admin"')[0],/Arun Devanathan|owner@example.test|value="5000"/);
  const first=revision(sqlite);
  assert.match(location(await call('/fundraising/pledge',owner,values({revision:first,amount:'8000',recognition:'credit'}))),/result=saved/);
  assert.match(location(await call('/fundraising/pledge',owner,values({revision:first,action:'withdraw'}))),/result=stale/);
  assert.match(location(await call('/fundraising/pledge',owner,values({revision:revision(sqlite),action:'withdraw'}))),/result=withdrawn/);
  const remaining=await body(await call('/fundraising',owner));
  assert.match(remaining,/₹16,000/);assert.match(remaining,/Your pledge for Sharanya Earth Foundation: ₹2,000/);
  assert.doesNotMatch(remaining,/Your pledge for IIM Ahmedabad: ₹8,000/);
});
test('saved pledges keep their payment buttons at the top and above the edit form after clicks and revisits',async()=>{
  const {call,ordinary,sqlite}=await setup();
  const buttons=(html,cause)=>html.split(`class="cta giving-pay" href="/fundraising/${cause}/payment"`).length-1;
  for(const [cause,payee,amount] of [['iima','IIMA','5000'],['sharanya','Sharanya','2300']]){
    const saved=await call('/fundraising/pledge',ordinary,values({cause,amount}));
    const confirmation=await body(await call(location(saved),ordinary));
    assert.equal(buttons(confirmation,cause),2);
    assert.ok(confirmation.includes(`>Complete payment for ${payee} <`));
    if(cause==='iima')assert.equal(buttons(confirmation,'sharanya'),0);
    await call(`/fundraising/${cause}/payment`,ordinary);
  }
  const page=await body(await call('/fundraising',ordinary));
  const header=page.split('class="giving-progress"')[0];
  assert.match(header,/₹5,000[^]*?Complete payment for IIMA[^]*?₹2,300[^]*?Complete payment for Sharanya/);
  for(const cause of ['iima','sharanya']){
    assert.equal(buttons(header,cause),1);
    const card=page.split(`id="pledge-${cause}"`)[1].split('<form')[0];
    assert.equal(buttons(card,cause),1);
  }
  await call('/fundraising/pledge',ordinary,values({action:'withdraw',revision:revision(sqlite,2)}));
  const remaining=await body(await call('/fundraising',ordinary));
  assert.equal(buttons(remaining,'iima'),0);
  assert.equal(buttons(remaining,'sharanya'),2);
});
test('payment redirects update only the signed-in donor’s matching pledge and report each cause separately',async()=>{
  const {call,ordinary,owner,sqlite}=await setup();
  const path='/fundraising/iima/payment';
  const clicks=()=>sqlite.prepare('SELECT payment_clicked_at FROM fundraising_pledges ORDER BY member,cause').all().map(r=>r.payment_clicked_at);
  for(const cookie of [ordinary,owner]){
    for(const cause of ['iima','sharanya'])await call('/fundraising/pledge',cookie,values({cause}));
  }
  assert.equal((await call(path,ordinary,{})).status,404);
  assert.equal((await call('/fundraising/other/payment',ordinary)).status,404);
  await call(path,ordinary,null,{'Sec-Purpose':'prefetch'});
  await call(path,ordinary,null,{'Sec-Fetch-Site':'cross-site'});
  assert.deepEqual(clicks(),[null,null,null,null]);
  const res=await call(path,ordinary,null,{'Sec-Fetch-Site':'same-origin','Sec-Fetch-Mode':'navigate','Sec-Fetch-User':'?1'});
  assert.equal(location(res),'https://endowment.iima.ac.in/donation-campaigns/pgp-2006/');
  assert.match(res.headers.get('Cache-Control'),/no-store/);
  const [first]=clicks();
  assert.ok(first>0);
  assert.deepEqual(clicks(),[first,null,null,null]);
  const admin=await body(await call('/fundraising/admin',owner));
  assert.match(admin,/IIM Ahmedabad pledges[^]*?1 of 2 clicked the payment link[^]*?Last click: [^<]+ IST/);
  assert.match(admin,/Sharanya Earth Foundation pledges[^]*?0 of 2 clicked the payment link/);
  const sheet=Buffer.from(await (await call('/fundraising/admin/pledges.xlsx',owner)).arrayBuffer()).toString('utf8');
  assert.match(sheet,/Payment link last clicked \(IST\)/);
  assert.equal((sheet.match(/ IST<\/t>/g)||[]).length,1);
  assert.equal(location(await call('/fundraising/sharanya/payment',owner)),'https://sharanyaearth.org/join-us/');
  assert.deepEqual(clicks().slice(0,3),[first,null,null]);
  assert.ok(clicks()[3]>0);
});
test('invalid or cross-origin pledges cannot enter production data',async()=>{
  const {call,owner,env,sqlite}=await setup();
  for(const change of [{amount:'0'},{amount:'1.2'},{amount:'1e6'},{amount:'100000001'},{recognition:'hidden'}]){
    assert.match(location(await call('/fundraising/pledge',owner,values(change))),/result=invalid/);
  }
  assert.equal((await call("/fundraising/pledge",owner,values({cause:"unknown"}))).status,400);
  const {default:worker}=await import('../worker.mjs');
  const req=new Request('https://test.example/fundraising/pledge',{method:'POST',headers:{Cookie:owner,Origin:'https://different.example'},body:new URLSearchParams(values())});
  assert.equal((await worker.fetch(req,env)).status,403);
  assert.equal(sqlite.prepare('SELECT count(*) AS total FROM fundraising_pledges').get().total,0);
});

test('header shows pledge progress by cause; IIMA explains the Endowment Fund without asking for a preference',async()=>{
  const {call,owner,sujay,tahseen,sqlite}=await setup();
  const first=await call('/fundraising',owner);
  assert.doesNotMatch(first.headers.get('Content-Security-Policy'),/sharanyaearth\.org/);
  const html=await body(first);
  assert.match(html,/<header class="giving-hero">(?:(?!<\/header>)[\s\S])*class="giving-meters"(?:(?!<\/header>)[\s\S])*₹1 crore target(?:(?!<\/header>)[\s\S])*₹25 lakh target/);
  assert.match(html,/collective commitment of ₹100 crore/);
  assert.ok(html.includes('href="/fundraising/iima/payment">Complete payment for IIMA ↗</a>'));
  assert.doesNotMatch(html,/pgp-2001/);
  const sources=[...html.matchAll(/<a class="giving-source"[^>]*>/g)].map(m=>m[0]);
  assert.equal(sources.length,5);
  assert.ok(html.includes('href="/fundraising/sharanya/payment">Complete payment for Sharanya ↗</a>'));
  assert.doesNotMatch(html,/class="giving-saved"|class="cta giving-pay"/);
  assert.ok(sources.every(link=>link.includes('target="_blank"')&&link.includes('rel="noopener noreferrer"')));
  assert.doesNotMatch(html,/>Scholarship<|>Research<|areas-of-support-scholarships-and-awards|areas-of-support-research-chairs/);
  assert.doesNotMatch(html,/name="preference"|IIMA preference|Individual amounts aren’t displayed/);
  assert.doesNotMatch(html,/Seminar hall|Classroom infrastructure|before asking anyone to pay/);
  assert.equal((html.match(/0 donors/g)||[]).length,2);
  assert.match(html,/src="\/fundraising\/photos\/animal-sanctuary-v1\.webp"/);
  assert.match(html,/<legend>Recognition<\/legend><div class="giving-choice-options">/);
  assert.match(html,/sharanyaearth\.org\/jimmy-joy\//);
  assert.doesNotMatch((await call('/',owner)).headers.get('Content-Security-Policy'),/sharanyaearth\.org/);
  assert.match(location(await call('/fundraising/pledge',owner,values({preference:'research'}))),/result=saved/);
  assert.equal(sqlite.prepare('SELECT preference FROM fundraising_pledges').get().preference,'');
  sqlite.exec("UPDATE fundraising_pledges SET preference='research'");
  await call('/fundraising/pledge',owner,values({amount:'6000',revision:revision(sqlite)}));
  assert.equal(sqlite.prepare('SELECT preference FROM fundraising_pledges').get().preference,'research');
  await call('/fundraising/pledge',sujay,values());
  await call('/fundraising/pledge',owner,values({cause:'sharanya',amount:'1000',preference:''}));
  const page=await body(await call('/fundraising',tahseen));
  assert.match(page,/href="#iima"[^]*?₹11,000[^]*?2 donors/);
  assert.match(page,/href="#sharanya"[^]*?₹1,000[^]*?1 donor</);
  assert.doesNotMatch(await body(await call('/fundraising/admin',sujay)),/Anonymous to classmates · Research/);
});
test('research migration preserves legacy preferences, amount, recognition and follow-up',async()=>{
  const {readFileSync}=await import('node:fs');
  const {sqlite}=fixture({skip:['0040_fundraising_research.sql']});
  sqlite.exec("INSERT INTO fundraising_pledges VALUES(1,'iima',5000,'credit','classroom',123,'original-revision',456,2)");
  const before=sqlite.prepare('SELECT * FROM fundraising_pledges').get();
  sqlite.exec(readFileSync(new URL('../migrations/0040_fundraising_research.sql',import.meta.url),'utf8'));
  assert.deepEqual(sqlite.prepare('SELECT * FROM fundraising_pledges').get(),before);
  sqlite.exec("UPDATE fundraising_pledges SET preference='research'");
  assert.equal(sqlite.prepare('SELECT preference FROM fundraising_pledges').get().preference,'research');
});

test('both same-origin Sharanya photos decode as WebP and inherit the fundraising access gate',async()=>{
  const {call,owner,sujay,ordinary,otherAdmin}=await setup();
  for(const file of ['animal-sanctuary-v1.webp','jimmy-joy-v1.webp']){
    const path='/fundraising/photos/'+file;
    assert.equal((await call(path)).status,303);
    assert.equal((await call(path,ordinary)).status,200);
    assert.equal((await call(path,otherAdmin)).status,200);
    assert.equal((await call(path,sujay)).status,200);
    const r=await call(path,owner);
    assert.equal(r.status,200);
    assert.equal(r.headers.get('Content-Type'),'image/webp');
    assert.equal(r.headers.get('Cache-Control'),'private, no-store');
    const bytes=Buffer.from(await r.arrayBuffer());
    assert.equal(bytes.subarray(0,4).toString(),'RIFF');
    assert.equal(bytes.subarray(8,12).toString(),'WEBP');
    assert.ok(bytes.length>1000);
  }
  assert.equal((await call('/fundraising/photos/unknown-v1.webp',owner)).status,404);
});

test('inline admin panel and Excel report contain pledges only, for the four named accounts',async()=>{
  const {call,owner,champi,sujay,tahseen,ordinary,otherAdmin,sqlite}=await setup();
  const url='/fundraising/admin/pledges.xlsx';
  assert.equal((await call(url)).status,303);
  for(const cookie of [ordinary,otherAdmin]){
    assert.equal((await call(url,cookie)).status,404);
    assert.equal((await call('/fundraising/admin',cookie)).status,404);
    assert.doesNotMatch(await body(await call('/',cookie)),/Download Excel/);
  }
  await call('/fundraising/pledge',owner,values({amount:'78654',preference:'research'}));
  await call('/fundraising/pledge',sujay,values({cause:'sharanya',amount:'34567',preference:'',recognition:'credit'}));
  const ownerPage=await body(await call('/fundraising',owner));
  assert.match(ownerPage,/Your pledge for IIM Ahmedabad: ₹78,654/);
  assert.match(ownerPage,/id="fundraising-admin"/);
  assert.doesNotMatch(ownerPage.split('id="fundraising-admin"')[0],/Sujay Shah|value="34567"|Download Excel/);
  for(const cookie of [owner,champi,sujay,tahseen]){
    const html=await body(await call('/fundraising',cookie));
    const admin=html.slice(html.indexOf('id="fundraising-admin"'));
    assert.match(admin,/Download Excel[\s\S]*Arun Devanathan[\s\S]*₹78,654[\s\S]*Sujay Shah[\s\S]*₹34,567/);
    const r=await call(url,cookie);
    assert.equal(r.status,200);
    assert.match(r.headers.get('Content-Type'),/spreadsheetml\.sheet/);
    assert.equal(r.headers.get('Content-Disposition'),'attachment; filename="section-dhoom-pledges.xlsx"');
    assert.equal(r.headers.get('Cache-Control'),'private, no-store');
    const bytes=Buffer.from(await r.arrayBuffer());
    const file=bytes.toString('utf8');
    assert.equal(bytes.readUInt32LE(0),0x04034b50);
    assert.match(file,/sheet name="Pledges"/);
    assert.match(file,/Arun Devanathan/);
    assert.match(file,/<c r="C[2-9]"><v>78654<\/v>/);
    assert.match(file,/Sharanya Earth Foundation/);
    assert.doesNotMatch(file,/IIMA preference/);
    assert.doesNotMatch(file,/owner@example\.test|committee@example\.test/);
  }
  await call('/fundraising/pledge',owner,values({revision:revision(sqlite),action:'withdraw'}));
  const saved=await call(url,tahseen);
  assert.doesNotMatch(Buffer.from(await saved.arrayBuffer()).toString('utf8'),/Arun Devanathan|78654/);
});

test('an ordinary classmate can save and withdraw their own pledge without seeing another donor',async()=>{
  const {call,sqlite,owner,ordinary}=await setup();
  assert.match(location(await call('/fundraising/pledge',owner,values({amount:'11223'}))),/result=saved/);
  assert.match(location(await call('/fundraising/pledge',ordinary,values({amount:'2200'}))),/result=saved/);
  const page=await body(await call('/fundraising',ordinary));
  assert.match(page,/Your pledge for IIM Ahmedabad: ₹2,200/);
  assert.match(page,/₹13,423/);
  assert.doesNotMatch(page,/Arun Devanathan|owner@example.test|₹11,223|value="11223"|Download Excel/);
  assert.match(location(await call('/fundraising/pledge',ordinary,values({action:'withdraw',revision:revision(sqlite,2)}))),/result=withdrawn/);
  assert.equal(sqlite.prepare('SELECT member FROM fundraising_pledges').get().member,44);
});

test('new pledges default to name credit, and saved anonymous choices stay selected',async()=>{
  const {call,ordinary}=await setup();
  const selected=(html,cause)=>html.match(new RegExp('id="pledge-'+cause+'"[\\s\\S]*?<input type="radio" name="recognition" value="(anonymous|credit)" checked>'))?.[1];
  const opening=await body(await call('/fundraising',ordinary));
  assert.equal(selected(opening,'iima'),'credit');
  assert.equal(selected(opening,'sharanya'),'credit');
  assert.match(location(await call('/fundraising/pledge',ordinary,values({recognition:'anonymous'}))),/result=saved/);
  const saved=await body(await call('/fundraising',ordinary));
  assert.equal(selected(saved,'iima'),'anonymous');
  assert.equal(selected(saved,'sharanya'),'credit');
});

test('follow-up directory and script are restricted to fundraising admins',async()=>{
  const {call,owner,champi,sujay,tahseen,ordinary,otherAdmin,sqlite}=await setup();
  const url='/fundraising/admin/follow-up';
  sqlite.exec(`INSERT INTO roster VALUES (300,'Unregistered & <Friend>','9','Chippy'),(277,'Sachin Kumar Suman','21','Chipko'),(278,'Test','','');
    INSERT INTO reminder_mobiles VALUES (300,'6591234567');
    INSERT INTO roster_sections VALUES (300,'C');
    INSERT INTO attendance VALUES (300,'declined');
    INSERT INTO reunion_tracker(member,status) VALUES (300,'attending'),(2,'attending'),(240,'declined');
    UPDATE members SET attendance_private=1 WHERE id=2;`);
  for(const target of [url,url+'.js']){
    assert.equal((await call(target)).status,303);
    for(const cookie of [ordinary,otherAdmin]){
      assert.equal((await call(target,cookie)).status,404);
      assert.ok(!(await body(await call('/fundraising',cookie))).includes(url));
    }
    assert.equal((await call(target,owner,{})).status,404);
  }
  await call('/fundraising/pledge',owner,values());
  await call('/fundraising/pledge',owner,values({cause:'sharanya'}));
  await call('/fundraising/pledge',champi,values());
  await call('/fundraising/pledge',sujay,values({cause:'sharanya'}));
  for(const cookie of [owner,champi,sujay,tahseen]){
    const page=await body(await call('/fundraising',cookie));
    assert.ok(page.includes('href="'+url+'"'));
    assert.doesNotMatch(page,/6591234567/);
    const response=await call(url,cookie);
    assert.equal(response.headers.get('Cache-Control'),'private, no-store');
    const html=await body(response);
    assert.match(html,/7 of 7 batchmates/);
    assert.doesNotMatch(html,/Sachin Kumar Suman|Chipko|href="\/people\/278"/);
    assert.match(html,/Unregistered &amp; &lt;Friend&gt;/);
    assert.match(html,/tel:\+6591234567/);
    assert.match(html,/https:\/\/wa.me\/6591234567/);
    assert.match(html,/mailto:owner@example.test/);
    assert.match(html,/No contact on file/);
    const rows=html.match(/<li data-attendance=[\s\S]*?<\/li>/g);
    assert.equal(rows.length,7);
    for(const [id,attendance,pledges] of [[44,'unknown','11'],[161,'unknown','10'],[240,'declined','01'],[300,'attending','00'],[2,'private','00']]){
      const row=rows.find(r=>r.includes('href="/people/'+id+'"'));
      assert.ok(row.includes('data-attendance="'+attendance+'" data-pledges="'+pledges+'"'));
    }
    const script=await call(url+'.js',cookie);
    assert.match(script.headers.get('Content-Type'),/javascript/);
    assert.doesNotMatch(await body(script),/6591234567|owner@example.test/);
  }
  await call('/fundraising/pledge',owner,values({action:'withdraw',revision:revision(sqlite)}));
  assert.match(await body(await call(url,champi)),/data-pledges="01">\s*<div class="fu-name"><a href="\/people\/44">/);
});
