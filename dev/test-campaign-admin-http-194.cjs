'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),{spawn}=require('node:child_process'),{JSDOM}=require('jsdom');
const base='http://127.0.0.1:8142',pause=()=>new Promise(r=>setTimeout(r,15));
async function until(test,message){const deadline=Date.now()+10000;while(!test()&&Date.now()<deadline)await pause();assert.ok(test(),message);}
async function run(future){const server=spawn(process.execPath,['dev/campaign-server-193.cjs','--admin-preview',...(future?['--open-preview']:[])],{env:{...process.env,BM_PINTO_CAMPAIGN_PORT:'8142'},windowsHide:true,stdio:['ignore','pipe','pipe']});let dom;
try{
 await new Promise((resolve,reject)=>{let output='';const timeout=setTimeout(()=>reject(Error('Servidor sin iniciar')),30000);server.stdout.on('data',data=>{output+=data;if(output.includes('Campaña aislada:')){clearTimeout(timeout);resolve();}});server.stderr.on('data',data=>process.stderr.write(data));server.once('exit',code=>{clearTimeout(timeout);reject(Error('Servidor terminado '+code));});});
 const calls=[],html=await(await fetch(base+'/panel')).text();dom=new JSDOM(html,{url:base+'/panel',runScripts:'outside-only'});const w=dom.window,d=w.document;w.Request=Request;w.Headers=Headers;w.AbortSignal=AbortSignal;w.HTMLElement.prototype.scrollIntoView=function(){};w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;};
 w.fetch=(input,init)=>{const url=new URL(String(input),base);assert.equal(url.origin,base,'No se contacta con producción');if(init?.body)calls.push({path:url.pathname,args:JSON.parse(init.body)});return fetch(url,init);};
 w.eval(fs.readFileSync('dev-guard.js','utf8'));w.eval(fs.readFileSync('club-auth.js','utf8'));await w.ClubAuth.signIn('admin@example.test','PruebaLocal123!');
 for(const name of ['temporada-club.js','panel.js','temporadas-admin.js'])w.eval(fs.readFileSync(name,'utf8'));
 await until(()=>!d.getElementById('panel').hidden,'Panel cargado');assert.equal(d.getElementById('registrationSeason').value,'2026');assert.equal(d.getElementById('registrationSeason').disabled,false);
 assert.ok(!calls.some(c=>c.path.endsWith('campaign_state_194')));d.getElementById('tabSeasons').click();await until(()=>d.querySelectorAll('[data-campaign-kind]').length===2,'Campañas cargadas');
 const button=(kind,operation)=>d.querySelector(`[data-campaign-kind=${kind}] [data-campaign-action=${operation}]`);
 const review=async(kind,operation)=>{button(kind,operation).click();await until(()=>d.getElementById('campaignReview').open,'Revisión abierta');};
 if(!future){
  await review('membership','open');assert.equal(d.getElementById('campaignApply').disabled,true);assert.match(d.getElementById('campaignReviewBody').textContent,/fecha de apertura/);d.getElementById('campaignCancel').click();
  await review('membership','save');assert.equal(d.getElementById('campaignApply').disabled,false);d.getElementById('campaignApply').click();await until(()=>d.getElementById('campaignReview').hidden,'Guardado');assert.match(d.getElementById('campaignHistory').textContent,/Guardar preparación/);assert.match(d.getElementById('campaignCurrent').textContent,/Nuevos socios: 2026\/2027/);
 }else{
  await review('registration','open');assert.equal(d.getElementById('campaignApply').disabled,false);d.getElementById('campaignApply').click();await until(()=>d.getElementById('campaignReview').hidden,'Inscripciones abiertas');await until(()=>d.getElementById('registrationSeason').value==='2027','El panel se actualiza');assert.equal(d.getElementById('memberSeason').value,'2026');assert.equal(d.getElementById('seasonsPane').hidden,false,'Permanece en temporadas');
  await review('membership','open');d.getElementById('campaignApply').click();await until(()=>d.getElementById('campaignReview').hidden,'Socios abiertos');await until(()=>d.getElementById('memberSeason').value==='2027','Socios actualizados');assert.match(d.getElementById('campaignCurrent').textContent,/Equipos y tienda: 2026\/2027/);
 }
 d.getElementById('registrationSeason').value='2027';d.getElementById('registrationSeason').dispatchEvent(new w.Event('change'));await until(()=>calls.some(c=>c.path.endsWith('admin_registration_page_189')&&c.args.p_filters.season==='2027'),'Filtro por año enviado');d.getElementById('memberSeason').value='2027';d.getElementById('memberSeason').dispatchEvent(new w.Event('change'));await until(()=>calls.some(c=>c.path.endsWith('admin_member_page_189')&&c.args.p_filters.season==='2027'),'Filtro de socios enviado');
 await w.ClubAuth.signOut();assert.equal(d.getElementById('campaignCards').textContent,'');assert.equal(d.getElementById('panel').hidden,true);
}finally{dom?.window.close();if(server.exitCode===null){const exited=new Promise(r=>server.once('exit',r));server.kill();await exited;}}}
(async()=>{await run(false);await run(true);console.log('PASS HTTP 194: panel y SQL reales en memoria, fechas bloqueadas, preparación sin cambiar campaña, apertura separada, filtros históricos, refresco del panel y cierre de sesión; sin conexiones externas.');})().catch(error=>{console.error(error.stack);process.exitCode=1;});
