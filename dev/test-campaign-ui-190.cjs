'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{JSDOM}=require('jsdom'),campaign=require('../temporada-club.js');
const root=path.resolve(__dirname,'..'),source=name=>fs.readFileSync(path.join(root,name),'utf8'),tick=()=>new Promise(resolve=>setTimeout(resolve,0));
const data=()=>({version:190,registrationYear:2026,membershipYear:2026,registrationRules:structuredClone(campaign.defaults),membershipRules:structuredClone(campaign.defaults)});
const page=name=>new JSDOM(name?source(name):'',{url:'https://example.test/',runScripts:'outside-only'});
(async()=>{
 const dom=page(),w=dom.window;w.AbortSignal=AbortSignal;let release,calls=0;
 try{
  w.fetch=async(url,options)=>{calls++;assert.ok(url.endsWith('bm_pinto_campaign_settings_190'));assert.equal(options.headers.Authorization,undefined);return await new Promise(resolve=>{release=()=>resolve({ok:true,json:async()=>data()});});};
  w.eval(source('temporada-club.js'));const first=w.ClubCampaign.load(),second=w.ClubCampaign.load();assert.equal(calls,1);release();assert.equal((await first).registration.season,'2026/2027');await second;
  const third=w.ClubCampaign.load();assert.equal(calls,2,'Una carga posterior vuelve a consultar la campaña');release();await third;assert.equal(w.localStorage.length,0,'No se persisten reglas desactualizadas');
  w.fetch=async()=>({ok:false});await assert.rejects(()=>w.ClubCampaign.load(),/Recarga/);
  w.fetch=async()=>({ok:true,json:async()=>({...data(),version:0})});await assert.rejects(()=>w.ClubCampaign.load(),/campaña/);
  w.fetch=async()=>({ok:true,json:async()=>data()});assert.equal((await w.ClubCampaign.load()).membership.membershipFee,35,'Reintento tras error');
  assert.throws(()=>campaign.season(2026,{...campaign.defaults,prorationStart:'02-30'}));assert.throws(()=>campaign.season(2026,{...campaign.defaults,prorationShares:{1:7}}));
 }finally{w.close();}
 const failed=page('inscripciones.html');try{failed.window.ClubCampaign={load:async()=>{throw Error('Campaña no disponible');}};failed.window.eval(source('inscripcion.js'));const early=new failed.window.Event('submit',{cancelable:true});failed.window.document.querySelector('#registration').dispatchEvent(early);assert.equal(early.defaultPrevented,true,'El envío nativo se bloquea también sin soporte de inert');await tick();assert.equal(failed.window.document.querySelector('#registration').hidden,true);assert.match(failed.window.document.querySelector('[role=alert]').textContent,/Campaña no disponible/);}finally{failed.window.close();}
 const member=page('socios.html'),m=member.window;let ready,requests=0,concept;
 try{
  m.AbortSignal=AbortSignal;m.ClubCampaign={load:()=>new Promise(resolve=>{ready=resolve;})};m.eval(source('transferencias.js'));const transferRender=m.ClubTransfers.render;m.ClubTransfers={...m.ClubTransfers,render:(_node,value)=>{concept=value;transferRender(_node,value);}};
  m.fetch=async()=>{requests++;return {ok:true,json:async()=>({id:'local-reservation',base_fee:45,membership_discount:10,pending_installment_discount:0})};};
  m.eval(source('socios.js'));const form=m.document.querySelector('#profile');for(const [key,value]of Object.entries({fullName:'Persona ficticia',identifier:'00000000T',email:'persona@example.test',phone:'600000000',municipality:'Pinto'}))if(form.elements[key])form.elements[key].value=value;
  const submitted=form.onsubmit(new m.Event('submit',{cancelable:true}));assert.equal(requests,0,'No se reserva antes de conocer la campaña');
  ready({membership:campaign.season(2027,{...campaign.defaults,membershipFee:45})});await submitted;
  assert.equal(requests,1);assert.match(m.document.querySelector('h1').textContent,/2027\/2028/);assert.match(m.document.querySelector('#membershipFeeNote').textContent,/45,00/);assert.match(m.document.querySelector('#requestSummary').textContent,/35,00/);assert.equal(concept,'SOCIO · Persona ficticia · 2027/2028');assert.equal(m.document.querySelector('#receiptStep').hidden,false);
 }finally{m.close();}
 const unavailable=page('socios.html');try{const u=unavailable.window;u.ClubCampaign={load:async()=>{throw Error('Temporada no disponible');}};u.eval(source('socios.js'));await tick();assert.equal(u.document.querySelector('#profile button[type=submit]').disabled,true);assert.equal(u.document.querySelector('#renewal button[type=submit]').disabled,true);const radio=u.document.querySelector('[name=kind][value=renew]');radio.checked=true;radio.dispatchEvent(new u.Event('change'));assert.match(u.document.querySelector('#status').textContent,/Temporada no disponible/);}finally{unavailable.window.close();}
 console.log('PASS 190 interfaz: carga compartida sin caché persistente, reintento, configuración inválida bloqueada, formularios cerrados ante error y cuota/concepto de socios según campaña.');
})().catch(error=>{console.error(error.stack);process.exitCode=1;});
