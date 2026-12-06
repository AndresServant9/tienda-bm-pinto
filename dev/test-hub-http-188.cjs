'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{JSDOM}=require('jsdom');
const root=path.resolve(__dirname,'..'),base='http://127.0.0.1:'+Number(process.env.BM_PINTO_DEVELOPMENT_PORT||8148),tick=()=>new Promise(r=>setTimeout(r,10));
(async()=>{const page=await fetch(base+'/mi-club');assert.equal(page.status,200);assert.ok((await page.text()).includes('mi-club.js?v=188'));
 const dom=new JSDOM(fs.readFileSync(path.join(root,'mi-club.html'),'utf8'),{url:base+'/mi-club',runScripts:'outside-only'}),w=dom.window,calls=[];w.Request=Request;w.AbortSignal=AbortSignal;w.fetch=(input,init)=>{const url=new URL(String(input),base);assert.equal(url.origin,base,'No se contacta con Supabase real');calls.push(url.pathname);return fetch(url,init);};
 try{
  for(const file of ['dev-guard.js','club-auth.js','calendario-cuotas.js','mi-club.js'])w.eval(fs.readFileSync(path.join(root,file),'utf8'));
  await w.ClubAuth.signIn('familia@example.test','PruebaLocal123!');const limit=Date.now()+10000;while(w.document.getElementById('hubContent').hidden&&Date.now()<limit)await tick();
  assert.equal(w.document.getElementById('hubContent').hidden,false);assert.equal(w.document.querySelectorAll('#hubPlayers article').length,2);assert.equal(w.document.querySelectorAll('#hubOrders article').length,1);assert.match(w.document.getElementById('hubTotals').textContent,/820,00/);
  assert.equal(calls.filter(p=>p.endsWith('bm_pinto_my_club_summary_188')).length,1);assert.ok(!calls.some(p=>p.endsWith('bm_pinto_player_dossier')));
  await w.ClubAuth.signOut();assert.equal(w.document.getElementById('hubContent').hidden,true);assert.equal(w.document.getElementById('hubPlayers').textContent,'');
  const blocked=await fetch(base+'/__test__/rest/v1/rpc/bm_pinto_my_club_summary_188',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});assert.equal(blocked.status,400);assert.equal((await blocked.json()).code,'42501');
  console.log('PASS 188 HTTP: página/SQL/interfaz integrados, una petición de resumen, hermanos y cuotas, salida limpia y consulta anónima bloqueada. Solo datos ficticios locales.');
 }finally{w.close();}
})().catch(error=>{console.error(error.stack);process.exitCode=1;});
