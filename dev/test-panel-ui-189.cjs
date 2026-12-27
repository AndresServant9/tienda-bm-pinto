'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{JSDOM}=require('jsdom');
const root=path.resolve(__dirname,'..'),tick=()=>new Promise(r=>setTimeout(r,5));
const registrations=Array.from({length:47},(_,i)=>({id:'reg-'+i,received_at:'2026-11-20T12:00:00Z',summary:{players:[{name:i===0?'=SUM(1)':'Jugador '+i,category:'Cadete',division:'male',team:'standard',hasKit:true}]},payment_flags:{mode:'single',confirmed:100,in_review:0,pending:0,installments:[]},account_linked:true,account_email:'familia@example.test',dorsals:[]}));
const members=Array.from({length:45},(_,i)=>({id:'member-'+i,profile:{fullName:'Socio '+i,email:'socio'+i+'@example.test'},kind:'new',received_at:'2026-11-20T12:00:00Z',approved_at:null,rejected_at:null,awaiting_receipt:false,is_campaign:true,card_state:null}));
const regPage=(page,total=47)=>({version:189,page,limit:20,total,rows:structuredClone(registrations.slice((page-1)*20,page*20)),totals:{confirmed:4700,in_review:0,pending:0},tasks:{review:2,overdue:4,unlinked:3},options:{teams:['Cadete masculino'],categories:['Cadete']},kits:{total:0,exportable:0,fitted:0},has_installments:false});
(async()=>{const dom=new JSDOM(fs.readFileSync(path.join(root,'panel.html'),'utf8'),{url:'https://example.test/panel',runScripts:'outside-only'}),w=dom.window,d=w.document;let changed,hold=null,fail=false,blob,exportHold=null;const calls=[];
 w.HTMLElement.prototype.scrollIntoView=function(){};w.confirm=()=>true;w.Blob=Blob;w.URL.createObjectURL=value=>{blob=value;return 'blob:test';};w.URL.revokeObjectURL=()=>{};w.HTMLAnchorElement.prototype.click=function(){};
 w.ClubCampaign={load:async()=>({membership:{season:'2026/2027',membershipFee:35}})};
 w.ClubAuth={getSession:async()=>({access_token:'admin',user:{id:'admin'}}),isAdmin:async()=>!process.argv.includes('--management'),canManageClub:async()=>true,subscribe:fn=>changed=fn,authorized:async(route,args)=>{calls.push({route,args});
  if(route.endsWith('admin_registration_page_189')){if(hold)return hold;if(fail)throw Error('Fallo simulado');return regPage(args.p_page);}
  if(route.endsWith('admin_member_page_189')){const filtered=members.filter(m=>args.p_filters.state!=='pending'||!m.approved_at);return {version:189,page:args.p_page,limit:20,total:filtered.length,rows:structuredClone(filtered.slice((args.p_page-1)*20,args.p_page*20)),counts:{total:45,active:45,pending:filtered.length,approved:45-filtered.length,awaiting:0,rejected:0,archived:0,card_issue:0}};}
  if(route.endsWith('admin_registration_export_189'))return exportHold?await exportHold:structuredClone(registrations);
  if(route.endsWith('admin_validate_member_189')){members.find(m=>m.id===args.p_id).approved_at='2026-12-01T10:00:00Z';return {approved_at:'2026-12-01T10:00:00Z'};}
  if(route.endsWith('/functions/v1/enviar-carne-socio-campana'))return {sent:true};
  throw Error('Ruta inesperada '+route);
 }};
 const flush=async()=>{for(let i=0;i<6;i++)await tick();};
 w.eval(fs.readFileSync(path.join(root,'salud-sistema.js'),'utf8'));
 const original=w.ClubAuth.authorized;
 let pct=70,consultas=0,resolveLate;
 w.ClubAuth.authorized=async(route,args)=>{
   if(!route.endsWith('system_health_246'))return original(route,args);
   consultas++;
   const data={checked:new Date(),database:5e6*pct,queue:{total:1,due:0,retry:1,repeated:0,late:0},
     files:[{bucket:'bm-pinto-privados',bytes:pct*1e7,objects:3,missing:0,unlinked:1,unknown_size:0}],
     jobs:[{name:'archivos-privados-244',active:true,last:new Date(),status:'failed'}]};
   if(!pct)return new Promise(resolve=>resolveLate=()=>resolve(data));
   return data;
 };
 try{
  w.eval(fs.readFileSync(path.join(root,'panel.js'),'utf8'));await flush();assert.equal(d.getElementById('panel').hidden,false);assert.equal(d.getElementById('tabCoaches').hidden,process.argv.includes('--management'));assert.equal(d.querySelectorAll('#registrations>li').length,20);assert.match(d.getElementById('count').textContent,/47 inscripciones/);assert.match(d.getElementById('filteredPaymentTotals').textContent,/4700,00|4.700,00/);assert.ok(!calls.some(c=>c.route.endsWith('bm_pinto_list_registration_tests')));
  const tab=d.getElementById('tabHealth'),report=d.getElementById('healthReport');
  assert.equal(consultas,0);
  assert.equal(tab.hidden,process.argv.includes('--management'));
  tab.click();await flush();
  if(tab.hidden){
    w.location.hash='#salud';await flush();
    assert.equal(consultas,0);assert.equal(d.getElementById('healthPane').hidden,true);
  }else{
    for(pct of [69,70,85,95]){
      d.getElementById('healthRefresh').click();await flush();
      assert.equal(report.querySelectorAll('progress').length,2);
      assert.equal(report.textContent.includes('umbral del '+pct+' %'),pct>=70);
      assert.match(report.textContent,/sin v.nculo/);assert.match(report.textContent,/Fallida/);
    }
    pct=0;d.getElementById('healthRefresh').click();await flush();
    d.getElementById('tabRegistrations').click();resolveLate();await flush();
    assert.equal(report.textContent,'');
  }
  console.log('PASS 246 health panel permissions and navigation');

  d.querySelector('[data-page-next]').click();await flush();assert.equal(calls.filter(c=>c.route.endsWith('admin_registration_page_189')).at(-1).args.p_page,2);assert.match(d.querySelector('[data-page-information]').textContent,/21–40 de 47/);
  d.getElementById('exportRegistrations').click();await flush();const csv=await blob.text();assert.equal(csv.trim().split('\r\n').length,48);assert.ok(csv.includes("'=SUM(1)"),'Se conserva la protección frente a fórmulas CSV');
  d.getElementById('reference').value='x';d.getElementById('reference').dispatchEvent(new w.Event('input'));d.getElementById('reference').value='xy';d.getElementById('reference').dispatchEvent(new w.Event('input'));await new Promise(r=>setTimeout(r,300));await flush();assert.equal(calls.filter(c=>c.route.endsWith('admin_registration_page_189')).at(-1).args.p_page,1);assert.equal(calls.filter(c=>c.route.endsWith('admin_registration_page_189')).at(-1).args.p_filters.reference,'xy');
  let releaseExport;exportHold=new Promise(r=>releaseExport=r);blob=null;d.getElementById('exportRegistrations').click();await tick();d.getElementById('reference').value='changed';releaseExport(registrations);await flush();assert.equal(blob,null);assert.match(d.getElementById('status').textContent,/filtros han cambiado/);exportHold=null;
  d.getElementById('tabMembers').click();await flush();d.getElementById('memberNext').click();await flush();assert.match(d.getElementById('memberPageInformation').textContent,/21–40 de 45/);const approve=[...d.querySelectorAll('#membershipRequests button')].find(b=>b.textContent==='Validar y ver siguiente'&&!b.hidden);approve.click();await flush();assert.ok(calls.some(c=>c.route.endsWith('admin_validate_member_189')));assert.match(d.getElementById('membershipCounts').textContent,/44 coinciden/);assert.match(d.getElementById('memberPageInformation').textContent,/Página 2/);
  fail=true;d.getElementById('refresh').click();await flush();assert.match(d.getElementById('count').textContent,/no disponible/);assert.equal(d.querySelectorAll('#registrations>li').length,0);fail=false;
  let release;hold=new Promise(r=>release=r);d.getElementById('refresh').click();await tick();await changed(null);release(regPage(1));await flush();assert.equal(d.getElementById('panel').hidden,true);assert.equal(d.querySelectorAll('#registrations>li').length,0);assert.equal(d.getElementById('membershipRequests').textContent,'');
  console.log('PASS 189 UI: páginas del servidor, totales globales, búsqueda agrupada, exportación completa desde página 2 y protección CSV, filtros cambiados, validar/siguiente entre páginas, error y cierre de sesión.');
 }finally{w.close();}
})().catch(error=>{console.error(error.stack);process.exitCode=1;});
