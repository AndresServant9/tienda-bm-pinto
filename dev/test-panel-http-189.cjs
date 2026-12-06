'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{JSDOM}=require('jsdom');
const root=path.resolve(__dirname,'..'),base='http://127.0.0.1:'+Number(process.env.BM_PINTO_DEVELOPMENT_PORT||8140),tick=()=>new Promise(r=>setTimeout(r,10));
(async()=>{const dom=new JSDOM(fs.readFileSync(path.join(root,'panel.html'),'utf8'),{url:base+'/panel',runScripts:'outside-only'}),w=dom.window,d=w.document;const calls=[];w.Request=Request;w.AbortSignal=AbortSignal;w.HTMLElement.prototype.scrollIntoView=function(){};
 w.fetch=(input,init)=>{const url=new URL(String(input),base);assert.equal(url.origin,base,'No se contacta con producción');calls.push(url.pathname);return fetch(url,init);};
 const until=async f=>{const end=Date.now()+10000;while(!f()&&Date.now()<end)await tick();assert.ok(f(),d.getElementById('status').textContent);};
 try{
  for(const file of ['dev-guard.js','club-auth.js','temporada-club.js','panel.js'])w.eval(fs.readFileSync(path.join(root,file),'utf8'));
  await w.ClubAuth.signIn('admin@example.test','PruebaLocal123!');await until(()=>!d.getElementById('panel').hidden);assert.match(d.getElementById('count').textContent,/inscripci[oó]n/);assert.match(d.querySelector('[data-campaign-membership]').textContent,/2026\/2027/);assert.ok(calls.some(p=>p.endsWith('bm_pinto_admin_registration_page_189')));assert.ok(!calls.some(p=>p.endsWith('bm_pinto_list_registration_tests')));
  d.getElementById('tabMembers').click();await until(()=>!d.getElementById('loadMembershipRequests').disabled);d.getElementById('memberState').value='';d.getElementById('memberState').dispatchEvent(new w.Event('change'));await until(()=>d.querySelectorAll('#membershipRequests>li').length>0);assert.ok(calls.some(p=>p.endsWith('bm_pinto_admin_member_page_189')));
  await w.ClubAuth.signOut();assert.equal(d.getElementById('panel').hidden,true);assert.equal(d.getElementById('membershipRequests').textContent,'');console.log('PASS 189/190 HTTP: administrador, configuración pública, páginas SQL de inscripciones/socios y cierre de sesión; sin llamadas a producción ni descargas globales antiguas.');
 }finally{w.close();}
})().catch(error=>{console.error(error.stack);process.exitCode=1;});
