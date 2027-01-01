'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{JSDOM}=require('jsdom');
const dom=new JSDOM('<section id="noticeCard"><div id="hubActions"></div><div id="hubNotices"></div></section><main></main>',{runScripts:'outside-only'});
const w=dom.window,d=w.document;
for(const f of ['calendario-cuotas.js','gestiones-club.js'])w.eval(fs.readFileSync(path.join(__dirname,'..',f),'utf8'));
(async()=>{
 const read=new Set();
 w.ClubAuth={authorized:async(name,args)=>{
  assert.ok(name.endsWith('/bm_pinto_notice_reads'));
  if(args.p_key){assert.equal(args.p_read,true);read.add(args.p_key)}
  return [...read];
 }};
 const data={members:Array.from({length:30},(_,i)=>({id:i,approved_at:new Date().toISOString()}))};
 data.members.push({id:'anterior',approved_at:new Date(Date.now()-31*86400000).toISOString()});
 const target=d.querySelector('#hubNotices'),paint=()=>w.ClubGestiones.notices(target,data,()=>true);
 await paint();assert.equal(target.querySelectorAll('article').length,3);assert.match(target.textContent,/de 30/);
 await target.querySelector('article button').onclick();
 await paint();assert.match(target.textContent,/de 29/);assert.equal(read.size,1);
 target.querySelector(':scope > div > button:last-child').click();assert.match(target.textContent,/4–6/);
 assert.doesNotMatch(target.textContent,/Marcar como no leído/);
 await w.ClubGestiones.notices(target,{members:[]},()=>true);assert.ok(d.querySelector('#noticeCard').hidden);
 const rows=['Lucas','Vera','Ana'].map((name,i)=>({id:'reg'+i,payments:{player_names:[name],installments:[{status:'pending',amount:120,due_on:'2027-02-01',schedule:'standard',installment:2}]}}));
 const cal=w.ClubCalendar,events=cal.eventsFor([...rows,rows[0]]);
 assert.equal(events.length,3);
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
 w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'))};
 const button=cal.controls(events);d.querySelector('main').append(button);button.click();
 const inputs=d.querySelectorAll('dialog input'),google=d.querySelector('dialog a');
 assert.equal(inputs.length,3);assert.equal(google.hidden,true);
 inputs[0].click();inputs[1].click();assert.equal(google.hidden,false);
 assert.equal(google.hostname,'calendar.google.com');assert.ok(!google.href.includes('Ana'));
 inputs[2].click();assert.ok(d.querySelector('dialog button').disabled);
 inputs[0].click();inputs[2].click();assert.ok(!d.querySelector('dialog button').disabled);
 d.querySelector('dialog button:last-child').click();assert.equal(d.querySelectorAll('dialog').length,0);
 console.log('PASS 276 avisos caducados, descartados y paginados, calendario con tres hermanos sin duplicados');
})().catch(e=>{console.error(e.message.slice(0,160));process.exitCode=1}).finally(()=>dom.window.close());
