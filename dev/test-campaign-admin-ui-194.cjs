'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),{JSDOM}=require('jsdom');
const tick=()=>new Promise(r=>setImmediate(r));
(async()=>{const dom=new JSDOM(fs.readFileSync('panel.html','utf8'),{url:'https://example.test/panel',runScripts:'outside-only'}),w=dom.window,d=w.document;const calls=[];let session={user:{id:'admin'},access_token:'token'},subscribers=[],hold;
const state={version:194,today:'2026-12-07',clubYear:2026,registrationYear:2026,membershipYear:2026,history:[],seasons:[2027,2026].map(year=>({year,season:year+'/'+(year+1),rules:{membershipFee:35,paymentDates:['07-01','09-15','12-24']},registration:{ready:true,enabled:year===2026,open:year===2026,selected:year===2026,from:null,until:(year+1)+'-06-30',count:0},membership:{ready:true,enabled:year===2026,open:year===2026,selected:year===2026,from:year+'-06-01',until:(year+1)+'-08-31',count:0},templateExists:true,validUntil:(year+1)+'-08-31',dorsals:{reserved:0,sourceCount:0,fresh:false}}))};
let lastPreview;w.HTMLElement.prototype.scrollIntoView=function(){};w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;};
w.ClubAuth={getSession:async()=>session,isAdmin:async()=>true,subscribe:fn=>subscribers.push(fn),authorized:async(route,args)=>{calls.push({route,args});if(route.endsWith('state_194'))return hold?await hold:structuredClone(state);if(route.endsWith('preview_194')){lastPreview={version:194,...args,previousYear:2026,allowed:args.p_operation!=='open',reason:'Todavía no ha llegado la fecha de apertura.',from:args.p_from,token:'revision-ficticia',target:structuredClone(state.seasons[0]),warnings:[]};return lastPreview;}if(route.endsWith('apply_194')){state.history.push({kind:args.p_kind,operation:args.p_operation,season:'2027/2028',actor:'admin@example.test',created_at:'2026-12-07T12:00:00Z'});return {version:194,state:structuredClone(state)};}throw Error(route);}};
const flush=async()=>{for(let i=0;i<8;i++)await tick();};
try{
 w.eval(fs.readFileSync('temporadas-admin.js','utf8'));assert.equal(calls.length,0,'La pestaña es de carga diferida');await w.ClubCampaignAdmin.refresh();assert.equal(d.querySelectorAll('[data-campaign-kind]').length,2);assert.match(d.getElementById('campaignCurrent').textContent,/2026\/2027/);
 const choose=(kind,op)=>d.querySelector(`[data-campaign-kind=${kind}] [data-campaign-action=${op}]`);
 choose('membership','open').click();await flush();assert.equal(d.getElementById('campaignReview').open,true);assert.equal(d.getElementById('campaignApply').disabled,true);assert.match(d.getElementById('campaignReviewBody').textContent,/fecha de apertura/);assert.ok(!calls.some(c=>c.route.endsWith('apply_194')));d.getElementById('campaignCancel').click();assert.equal(d.getElementById('campaignReview').open,false);
 choose('membership','save').click();await flush();assert.match(d.getElementById('campaignReviewBody').textContent,/no habrá apertura automática/);d.getElementById('campaignCancel').click();assert.ok(!calls.some(c=>c.route.endsWith('apply_194')));
 choose('registration','prepare').click();await flush();assert.equal(d.getElementById('campaignApply').disabled,false);d.getElementById('campaignApply').click();d.getElementById('campaignApply').click();await flush();assert.equal(calls.filter(c=>c.route.endsWith('apply_194')).length,1);assert.match(d.getElementById('campaignHistory').textContent,/Preparar dorsales/);assert.equal(d.getElementById('campaignReview').hidden,true);
 const select=d.getElementById('campaignYear-membership');select.value='2026';select.dispatchEvent(new w.Event('change'));assert.equal(choose('membership','close').disabled,false);assert.equal(choose('membership','save').disabled,true);
 w.ClubAuth.canManageClub=async()=>true;
 w.ClubAuth.isAdmin=async()=>false;
 await w.ClubCampaignAdmin.refresh();assert.equal(d.querySelector('.sport-card'),null);
 w.ClubAuth.isAdmin=async()=>true;
 const auth=w.ClubAuth.authorized;
 let blocked=true,applied=0;
 w.ClubAuth.authorized=async(route,args)=>{
  if(route.endsWith('sport_preview_257'))return {year:2027,token:'preview',reason:blocked?'Hasta julio':null,
   coaches:[{id:'a',label:'Entrenador A'},{id:'b',label:'Entrenador B'}],missing:[],
   groups:['A','B'].map((variant,i)=>({k:'cadete:male',label:'Cadete masculino',variant,fid:i+1,n:22,suggested:['a'],assigned:[]})),
   players:[{id:'p',k:'cadete:male',label:'Cadete',name:'Jugador de prueba'},{id:'q',k:'cadete:male',label:'Cadete',name:'Sin ficha',reason:'Sin inscripción vinculada'}]};
  if(route.endsWith('sport_apply_257')){
   applied++;assert.equal(args.p_token,'preview');assert.equal(args.p_coaches.length,1);assert.equal(args.p_coaches[0].id,'b');
   assert.equal(args.p_players.length,1);assert.equal(args.p_players[0].id,'p');
   return {year:2027,state:{...state,clubYear:2027,registrationYear:2027,membershipYear:2027}};
  }
  return auth(route,args);
 };
 await w.ClubCampaignAdmin.refresh();
 const openSport=async()=>{d.querySelector('.sport-card button').click();await flush();};
 const confirm=d.getElementById('campaignApply'),inputs=()=>d.querySelectorAll('#campaignReviewBody input');
 await openSport();inputs()[4].click();assert.ok(confirm.disabled);d.getElementById('campaignCancel').click();
 blocked=false;await openSport();
 const [first,second,player,unlinked,ack]=inputs();
 assert.ok(first.checked&&unlinked.disabled&&!player.checked&&confirm.disabled);
 first.click();ack.click();assert.ok(confirm.disabled);
 second.click();player.click();assert.ok(!confirm.disabled);
 confirm.click();confirm.click();await flush();
 assert.equal(applied,1);assert.match(d.getElementById('campaignCurrent').textContent,/2027\/2028/);
 assert.equal(d.querySelector('.sport-card'),null);assert.equal(d.getElementById('campaignReview').open,false);
 console.log('PASS 257 UI · roles, fecha, A/B, selección de entrenador y jugador, confirmación única.');
 let release;hold=new Promise(r=>release=r);const loading=w.ClubCampaignAdmin.refresh();await tick();session=null;subscribers.forEach(fn=>fn(null));release(state);await loading;assert.equal(d.getElementById('campaignCards').textContent,'');assert.equal(d.getElementById('campaignHistory').textContent,'');assert.equal(d.getElementById('campaignReviewBody').textContent,'');
 console.log('PASS 194 UI: carga diferida, revisión previa, bloqueo de apertura anticipada, cancelación sin cambios, confirmar una sola vez, año seleccionado y limpieza al salir.');
}finally{w.close();}})().catch(error=>{console.error(error.stack);process.exitCode=1;});
