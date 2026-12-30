'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{JSDOM}=require('jsdom');
const root=path.resolve(__dirname,'..'),tick=()=>new Promise(r=>setTimeout(r,0));
const rows=[{id:'one',categories:['Cadete'],payments:{player_names:['Jugador uno'],total:440,confirmed:440,pending:0,in_review:0,installments:[]}},
 {id:'two',categories:['Infantil'],payments:{player_names:['Jugador dos'],total:360,confirmed:360,pending:0,in_review:0,installments:[]}}];
const values={bm_pinto_account_membership_196:null,bm_pinto_my_registration_tests:rows,bm_pinto_my_membership_requests:[{kind:'new',full_name:'Socio de ejemplo',season:'2026/2027',fee:35}],
 bm_pinto_my_registration_test_receipt_rejections:[],bm_pinto_my_registration_test_membership_discount:{discount:10},
 bm_pinto_my_registration_dorsals:[{registration_id:'two',player_index:0,number:42},{registration_id:'one',player_index:0,number:7},{registration_id:'unknown',player_index:0,number:99}]};
async function familyChecks({logout=false,memberFailure=false,coreFailure=false}={}){
 const dom=new JSDOM(fs.readFileSync(path.join(root,'mis-inscripciones.html'),'utf8'),{url:'https://example.test/mis-inscripciones',runScripts:'outside-only'}),w=dom.window,d=w.document,pending=new Map();let changed;
 w.ClubAuth={getSession:async()=>({access_token:'test',user:{id:'family'}}),subscribe:fn=>changed=fn,
  authorized:route=>new Promise((resolve,reject)=>pending.set(route.split('/').pop(),{resolve,reject}))};
 try{
  w.eval(fs.readFileSync(path.join(root,'mis-inscripciones.js'),'utf8'));await tick();
  assert.deepEqual([...pending.keys()].sort(),Object.keys(values).sort(),'Las consultas de inscripciones y socios empiezan en paralelo');
  if(logout)await changed(null);
  for(const [name,task] of pending){if((memberFailure&&name==='bm_pinto_my_membership_requests')||(coreFailure&&name==='bm_pinto_my_registration_tests'))task.reject(Error('fallo simulado'));else task.resolve(structuredClone(values[name]));}
  await tick();await tick();
  if(logout){assert.equal(d.getElementById('family').hidden,true);assert.equal(d.getElementById('enrollments').textContent,'');assert.equal(d.getElementById('membershipRequests').textContent,'');}
  else if(coreFailure){assert.match(d.getElementById('message').textContent,/No se pudieron cargar/);assert.match(d.getElementById('membershipRequests').textContent,/Socio de ejemplo/);}
  else {const cards=d.querySelectorAll('#enrollments>article');assert.equal(cards.length,2);assert.match(cards[0].textContent,/Dorsal 7/);assert.doesNotMatch(cards[0].textContent,/Dorsal 42|Dorsal 99/);assert.match(cards[1].textContent,/Dorsal 42/);assert.equal(d.getElementById('membershipDiscount').hidden,false);
   if(memberFailure)assert.match(d.getElementById('membershipRequestsStatus').textContent,/No se pudieron consultar/);else assert.match(d.getElementById('membershipRequests').textContent,/Socio de ejemplo/);
  }
 }finally{dom.window.close();}
}
function staticChecks(){
 const source=fs.readFileSync(path.join(root,'_headers'),'utf8'),rules=[];let current;
 for(const line of source.split(/\r?\n/)){if(!line.trim()||line.trim().startsWith('#'))continue;if(!/^\s/.test(line)){current={path:line.trim(),headers:[]};rules.push(current);}else current.headers.push(line.trim());}
 const effective=pathname=>{const headers=new Map();for(const rule of rules){const pattern=new RegExp('^'+rule.path.split('*').map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('.*')+'$');if(!pattern.test(pathname))continue;
  for(const entry of rule.headers){if(entry.startsWith('! ')){headers.delete(entry.slice(2).toLowerCase());continue;}const at=entry.indexOf(':'),name=entry.slice(0,at).toLowerCase(),value=entry.slice(at+1).trim();headers.set(name,headers.has(name)?headers.get(name)+', '+value:value);}}
 return headers;};
 assert.equal(effective('/assets/catalogo/example.jpg').get('cache-control'),'public, max-age=86400','Sin heredar no-store en imágenes públicas');
 for(const route of ['/club-tienda.js','/club-shell.css','/club-auth.js'])assert.equal(effective(route).get('cache-control'),'public, max-age=3600',route);
 for(const route of ['/escudo.png','/icons/icon-192.png'])assert.equal(effective(route).get('cache-control'),'public, max-age=86400',route);
 for(const route of ['/','/api/partidos','/temporada-club.js','/recuperar-cuenta','/socios','/ficha-jugador','/mis-inscripciones','/panel','/assets/privado.pdf'])assert.equal(effective(route).get('cache-control'),'no-store',route);
 const headers=effective('/assets/catalogo/example.jpg');assert.equal(headers.get('x-frame-options'),'DENY');assert.ok(headers.get('content-security-policy').includes("object-src 'none'"));
 assert.equal(effective('/sw.js').get('cache-control'),'no-cache');assert.equal(effective('/sw.js').get('service-worker-allowed'),'/');
}
(async()=>{staticChecks();await familyChecks();await familyChecks({logout:true});await familyChecks({memberFailure:true});await familyChecks({coreFailure:true});console.log('PASS 187 cargas: seis lecturas en paralelo, dorsales de cada inscripción, fallos parciales y cierre de sesión; caché solo en recursos estáticos públicos y CSP conservada.');})().catch(error=>{console.error(error.stack);process.exitCode=1;});
