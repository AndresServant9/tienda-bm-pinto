'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{JSDOM}=require('jsdom'),root=path.resolve(__dirname,'..'),tick=()=>new Promise(r=>setTimeout(r,0));
const payment={total:840,confirmed:160,in_review:0,pending:680,installments:[{status:'pending',amount:680,due_on:'2027-12-24',schedule:'standard',installment:3}]};
const fixture=()=>({version:188,admin:false,registrations:[{id:'reg',payments:structuredClone(payment)}],members:[],rejections:[],
 players:['a','b'].map(id=>({id,name:'Menor <img>',category:'Cadete',has_archive:false,membership_state:{season:'2026/2027',player:{is_member:false},guardians:[{name:'Madre de ejemplo',relationship:'mother'}]}})),
 orders:[{id:'order',reference:'Compra',total_cents:5700,created_at:'2026-11-28',payment_status:'confirmed',scope:'Pedido familiar',profile:'a'}]});
(async()=>{const dom=new JSDOM(fs.readFileSync(path.join(root,'mi-club.html'),'utf8'),{url:'https://example.test/mi-club',runScripts:'outside-only'}),w=dom.window,d=w.document;let changed,hold=null,failSession=false,session={user:{id:'owner',email:'familia@example.test'}},data=fixture();const calls=[];
 w.ClubAuth={getSession:async()=>{if(failSession)throw Error('Sesión no disponible');return session;},subscribe:fn=>changed=fn,
  authorized:async name=>{assert.ok(name.endsWith('bm_pinto_my_club_summary_196'),'El resumen no descarga fichas ni listas antiguas');calls.push(name);return hold?await hold:structuredClone(data);}};
 const flush=async()=>{for(let i=0;i<4;i++)await tick();},refresh=()=>d.getElementById('hubRefresh').click();
 try{
  w.eval(fs.readFileSync(path.join(root,'calendario-cuotas.js'),'utf8'));w.eval(fs.readFileSync(path.join(root,'mi-club.js'),'utf8'));await flush();
  assert.equal(calls.length,1);assert.equal(d.getElementById('hubContent').hidden,false);assert.match(d.getElementById('hubTotals').textContent,/840,00/);assert.doesNotMatch(d.getElementById('hubTotals').textContent,/1.680/);assert.equal(d.querySelectorAll('#hubOrders article').length,1);assert.equal(d.querySelectorAll('#hubPlayers article').length,2);assert.equal(d.querySelectorAll('#hubPlayers img').length,0);assert.equal(d.querySelectorAll('#hubPayments article').length,1);assert.equal(d.querySelectorAll('.calendar-trigger').length,1);assert.match(d.getElementById('hubPlayers').textContent,/Madre socia: Madre de ejemplo/);assert.equal(d.querySelector('#hubOrders a').getAttribute('href'),'ficha-jugador.html?player=a#playerOrders');
  data={...fixture(),admin:true,players:[]};refresh();await flush();assert.match(d.getElementById('hubPlayers').textContent,/Gestión del club/);
  data={version:188,admin:false,players:[],registrations:[],orders:[],members:[],rejections:[]};refresh();await flush();assert.equal(d.getElementById('noticeCard').hidden,true);assert.doesNotMatch(d.getElementById('hubTotals').textContent,/0,00/);
  data={version:188,admin:false};refresh();await flush();assert.equal(d.getElementById('hubContent').hidden,true);assert.match(d.getElementById('hubStatus').textContent,/No se pudo consultar/);assert.equal(d.getElementById('hubRefresh').disabled,false);
  failSession=true;refresh();await flush();assert.match(d.getElementById('hubStatus').textContent,/No se pudo consultar/);failSession=false;
  let release;hold=new Promise(r=>release=r);refresh();await tick();session=null;await changed(null);release(fixture());await flush();assert.equal(d.getElementById('hubContent').hidden,true);assert.equal(d.getElementById('hubPlayers').textContent,'');assert.equal(d.getElementById('hubAccount').textContent,'');
  hold=null;session={user:{id:'other',email:'otra@example.test'}};data={version:188,admin:false,players:[],registrations:[],orders:[],members:[],rejections:[]};await changed(session);await flush();assert.equal(d.getElementById('hubAccount').textContent,'otra@example.test');assert.equal(d.querySelectorAll('#hubOrders article').length,0);assert.doesNotMatch(d.getElementById('hubPlayers').textContent,/Menor/);
  console.log('PASS 188 UI: una lectura de resumen, importes únicos, socios, calendario y enlaces, admin personal, vacíos, datos incompletos sin falsos ceros, fallo de sesión y respuestas tardías al salir/cambiar cuenta.');
 }finally{dom.window.close();}
})().catch(error=>{console.error(error.stack);process.exitCode=1;});
