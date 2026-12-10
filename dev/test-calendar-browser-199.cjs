const fs=require('node:fs'),assert=require('node:assert/strict'),{JSDOM}=require('jsdom');
(async()=>{
 const helper=fs.readFileSync('partidos-cache.js','utf8'),ui=fs.readFileSync('partidos-equipo.js','utf8'),now=Date.now();
 const feed={team:227449,season:'2026/2027',checked_at:new Date(now-3600000).toISOString(),private_email:'never@example.test',plans:[{secret:true}],events:[{id:'one',date:'2027-01-19',time:'09:30',home:'Pinto',away:'Rival',status:'pending',round:'J5',_plan:{meeting_at:'private'},players:['No guardar'],receipt:'secret'}]};
 const open=()=>new JSDOM('<section id="box"></section>',{url:'https://example.test/entrenadores',runScripts:'outside-only'});
 let dom=open(),w=dom.window;w.eval(helper);w.ClubPublicCalendar.remember(227449,feed);
 const key=w.localStorage.key(0),saved=w.localStorage.getItem(key);assert.ok(key.startsWith('bm-pinto-public-calendar-199:'));assert.ok(!/private|secret|receipt|players|never@example/.test(saved),'Solo se guarda el calendario público, no datos del entrenador');
 assert.equal(w.ClubPublicCalendar.read(227449).checked_at,feed.checked_at);dom.window.close();
 const options={season:'2026/2027',groups:[{key:'benjamin:mixed',name:'Benjamines',teams:[{id:227449,name:'Pinto Azul',variant:'Azul',url:'https://resultadosbalonmano.isquad.es/maqueta/#v=equipo'}]}]};
 const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
 dom=open();w=dom.window;w.localStorage.setItem(key,saved);w.fetch=async()=>({ok:false,status:503});w.eval(helper);w.eval(ui);let box=w.document.getElementById('box');w.ClubMatches.render(box,options);await tick();
 assert.ok(box.textContent.includes('Pendiente de actualizar'));assert.ok(box.textContent.includes('Última actualización correcta'));assert.ok(box.querySelector('.match-next'));assert.ok(box.textContent.includes('09:30'));assert.equal(w.ClubPublicCalendar.read(227448),null);
 const old=JSON.parse(saved);old.checked_at=new Date(now-8*86400000).toISOString();w.localStorage.setItem(key,JSON.stringify(old));
 // Otra carga representa una nueva visita sin la copia temporal en memoria.
 dom.window.close();dom=open();w=dom.window;w.localStorage.setItem(key,JSON.stringify(old));w.fetch=async()=>({ok:false});w.eval(helper);w.eval(ui);box=w.document.getElementById('box');w.ClubMatches.render(box,options);await tick();
 assert.equal(box.querySelector('.match-next'),null);assert.ok(box.textContent.includes('todavía no hay un calendario guardado'));dom.window.close();
 dom=open();w=dom.window;w.localStorage.setItem(key,saved);w.fetch=async()=>({ok:true,json:async()=>({...feed,checked_at:new Date(now).toISOString(),events:[{...feed.events[0],time:'12:00'}]})});w.eval(helper);w.eval(ui);box=w.document.getElementById('box');w.ClubMatches.render(box,options);await tick();
 assert.equal(box.querySelector('.match-stale'),null);assert.ok(box.textContent.includes('12:00'));assert.equal(w.ClubPublicCalendar.read(227449).events[0].time,'12:00');dom.window.close();
 dom=open();w=dom.window;Object.defineProperty(w,'localStorage',{get(){throw Error('Disabled');}});w.eval(helper);w.ClubPublicCalendar.remember(227449,feed);assert.equal(w.ClubPublicCalendar.read(227449).team,227449,'Conserva una copia en memoria si no se permite guardar en el dispositivo');dom.window.close();
 console.log('PASS 199 navegador: conserva solo datos públicos, recupera después de recargar, avisa de datos pendientes, rechaza copias antiguas y retira el aviso al recuperar Federación.');
})().catch(error=>{console.error(error.stack);process.exitCode=1;});
