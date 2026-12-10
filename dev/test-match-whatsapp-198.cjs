const fs=require('node:fs'),assert=require('node:assert/strict'),{JSDOM}=require('jsdom');
(async()=>{
 const dom=new JSDOM('<main id="root"></main>',{url:'https://example.test/entrenadores',runScripts:'outside-only'}),w=dom.window,d=w.document,root=d.getElementById('root');
 const tick=()=>new Promise(resolve=>setTimeout(resolve,0));let actor='coach-example',subscriber,copied='',calls=0,mode='normal',pending;
 w.ClubAuth={current:()=>actor?{user:{id:actor}}:null,subscribe:fn=>{subscriber=fn;},authorized:async(route,body)=>{
  assert.ok(route.endsWith('/bm_pinto_coach_roster_182'));assert.equal(body.p_limit,100);calls++;
  if(mode==='pending')return new Promise(resolve=>pending=resolve);
  return {total:3,players:[{key:'one',name:'Ana de ejemplo',start_date:'2026-07-01'},{key:'two',name:'Leo de ejemplo',extra:true,origin_team:'Prebenjamines',start_date:'2026-12-01'},{key:'later',name:'Incorporación futura',start_date:'2026-12-20'}]};
 }};
 Object.defineProperty(w.navigator,'clipboard',{value:{writeText:async text=>{if(mode==='clipboard-fail')throw Error('Permiso denegado');copied=text;}}});
 w.HTMLElement.prototype.scrollIntoView=function(){};
 w.eval(fs.readFileSync('partidos-whatsapp.js','utf8'));
 const api=w.ClubMatchWhatsApp,team={id:227449,variant:'Azul'},group={key:'benjamin:mixed'},season='2026/2027';
 const event={id:'match-one',date:'2026-12-12',time:'09:30',home:'BM Móstoles',away:'Grupo Egido BM Pinto Azul',round:'J5',league:'Liga Benjamín',status:'pending',_confirmed:true,_plan:{meeting_at:'2026-12-12T09:00:00',venue:{name:'Polideportivo de ejemplo',town:'Madrid',address:'Calle de ejemplo, 1'}}};
 const text=api.message(event,team,{notice:'Buenas tardes.\n\nEl Rojo descansa.',includePlayers:true,names:['Ana E.','Leo']});
 assert.match(text,/5ª JORNADA DE LIGA/);assert.match(text,/Sábado 12\/12\/2026/);assert.match(text,/09:00 h \(partido 09:30 h\)/);assert.match(text,/JUGADORES\/AS EQUIPO AZUL/);assert.match(text,/1\. Ana E\.\n2\. Leo/);assert.ok(text.includes('https://www.google.com/maps/dir/'));assert.ok(!text.includes('equipacion')&&!text.includes('equipación'));assert.ok(!text.includes('pendiente de confirmar'));
 const unconfirmed=api.message({...event,_confirmed:false},team);assert.ok(!unconfirmed.includes('Polideportivo de ejemplo'));assert.ok(unconfirmed.includes('Convocatoria por confirmar'));assert.ok(unconfirmed.includes('Información pendiente de confirmar'));assert.ok(!unconfirmed.includes('09:00'));
 const wrongDay=api.message({...event,_plan:{...event._plan,meeting_at:'2026-12-11T09:00:00'}},team);assert.ok(wrongDay.includes('Convocatoria por confirmar'),'La convocatoria debe ser del mismo día');
 const cardFor=(teamValue=team,eventValue=event,groupValue=group)=>{const card=d.createElement('article');root.append(card);card.innerHTML='<details class="match-editor"><summary>Información del partido</summary></details>';api.attach(card,{event:eventValue,team:teamValue,group:groupValue,season});return card;};
 const card=cardFor();assert.ok(card.querySelector('.match-whatsapp'));const copy=card.querySelector('.match-whatsapp-copy');
 copy.click();await tick();assert.equal(calls,0,'Copiar información no consulta nombres');assert.ok(copied.includes('Lista de convocados: por confirmar.'));
 const editor=card.querySelector('.match-whatsapp-editor');editor.open=true;
 const include=card.querySelector('.match-callup-include input');include.checked=true;include.dispatchEvent(new w.Event('change'));await tick();
 assert.equal(calls,1);assert.equal(card.querySelectorAll('.match-callup-player').length,2,'Respeta incorporación del habitual');
 assert.equal(card.querySelector('img'),null);copy.click();await tick();assert.ok(card.querySelector('.match-whatsapp-status').textContent.includes('al menos un jugador'));
 const checks=card.querySelectorAll('.match-callup-choice input');for(const check of checks){check.checked=true;check.dispatchEvent(new w.Event('change'));}
 const alias=card.querySelector('.match-callup-alias input');alias.value='Ana E.';alias.dispatchEvent(new w.Event('input'));
 const notice=editor.querySelector('textarea');notice.value='Buenas tardes.\n\nEl equipo Rojo descansa.';notice.dispatchEvent(new w.Event('input'));
 copy.click();await tick();assert.ok(copied.includes('1. Ana E.\n2. Leo de ejemplo'));assert.ok(!copied.includes('Incorporación futura'));assert.ok(copied.includes('El equipo Rojo descansa.'));assert.ok(card.querySelector('.match-whatsapp-status').textContent.includes('Mensaje copiado'));
 const other=cardFor({id:227448,variant:'Rojo'},{...event,away:'BM Pinto Rojo'});other.querySelector('.match-whatsapp-copy').click();await tick();assert.ok(!copied.includes('Ana E.'));assert.ok(!other.textContent.includes('Ana E.'),'Cada variante tiene su borrador');
 const again=cardFor();again.querySelector('.match-whatsapp-copy').click();await tick();assert.ok(again.querySelector('.match-whatsapp-status').textContent.includes('cargue'));await tick();assert.equal(calls,1,'Reutiliza la plantilla durante la preparación');again.querySelector('.match-whatsapp-copy').click();await tick();assert.ok(copied.includes('Ana E.'),'Conserva el borrador del mismo partido');
 mode='clipboard-fail';again.querySelector('.match-whatsapp-copy').click();await tick();assert.equal(again.querySelector('.match-whatsapp-editor').open,true);assert.ok(again.querySelector('.match-whatsapp-preview').value.includes('Ana E.'));assert.ok(again.querySelector('.match-whatsapp-status').textContent.includes('No se pudo copiar automáticamente'));
 const cancelled=cardFor(team,{...event,status:'cancelled'});assert.equal(cancelled.querySelector('.match-whatsapp'),null);
 mode='pending';const late=cardFor(team,event,{key:'otra-categoria'}),lateInclude=late.querySelector('.match-callup-include input');lateInclude.checked=true;lateInclude.dispatchEvent(new w.Event('change'));await tick();actor=null;subscriber(null);pending({total:1,players:[{key:'private',name:'No debe aparecer tras salir'}]});await tick();assert.equal(d.querySelectorAll('.match-whatsapp').length,0);assert.ok(!d.body.textContent.includes('No debe aparecer tras salir'));
 actor='other-coach';subscriber({user:{id:actor}});mode='normal';const fresh=cardFor();fresh.querySelector('.match-whatsapp-copy').click();await tick();assert.ok(!copied.includes('Ana E.'),'Otra cuenta no hereda convocados');
 assert.ok(!fs.readFileSync('ficha-jugador.html','utf8').includes('partidos-whatsapp.js'),'No se carga en las familias');
 dom.window.close();
 console.log('PASS 198: mensaje con fecha, sede y convocatoria confirmadas; selección y alias por variante; incorporación de habituales; copia y alternativa manual; borradores aislados entre cuentas y sin respuestas tardías tras salir.');
})().catch(error=>{console.error(error.stack);process.exitCode=1;});
