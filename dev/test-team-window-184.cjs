const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{JSDOM}=require('jsdom');
(async()=>{const root=path.resolve(__dirname,'..'),dom=new JSDOM(fs.readFileSync(path.join(root,'entrenadores.html'),'utf8'),{url:'https://example.test/entrenadores',runScripts:'outside-only'}),w=dom.window,d=w.document,tick=()=>new Promise(r=>setTimeout(r,5));
let listener,session=null,coach=false,admin=false,hold=null,calls=[];
w.HTMLElement.prototype.scrollIntoView=function(){};w.scrollTo=()=>{};w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};w.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');this.dispatchEvent(new w.Event('close'));};
w.ClubAuth={current:()=>session,getSession:async()=>session,isAdmin:async()=>admin,subscribe:fn=>{listener=fn;},authorized:async(route,body)=>{
 calls.push({route,body});if(route.endsWith('my_club_roles'))return {coach};
 if(route.endsWith('coach_teams_182'))return {season:'2026/2027',teams:[{key:'benjamin:mixed',name:'Benjamines',players:2,favorite:false},{key:'infantil:male',name:'Infantil masculino',players:2,favorite:false}]};
 if(route.endsWith('set_favorite'))return null;
 if(route.endsWith('coach_matches_185'))return {season:'2026/2027',groups:[{name:'Infantil masculino',teams:[]}]};
 if(hold)return await hold;
 return {total:2,players:[{name:'<img src=x onerror=alert(1)>',dorsal:7,dorsal_status:'assigned',email:'NO EXPONER'},{name:'Jugador pendiente',dorsal:null,dorsal_status:'pending'}]};
}};
try{
 w.eval(fs.readFileSync(path.join(root,'partidos-equipo.js'),'utf8'));w.eval(fs.readFileSync(path.join(root,'entrenadores.js'),'utf8'));await tick();assert.equal(calls.length,0);assert.equal(d.querySelector('#coachContent').hidden,true);
 session={user:{id:'normal'}};await listener(session);assert.equal(d.querySelector('#coachContent').hidden,true);assert.ok(!calls.some(c=>c.route.endsWith('coach_teams_182')));
 coach=true;await listener(session);assert.equal(d.querySelectorAll('.coach-team').length,2);
 d.querySelectorAll('.coach-favorite')[1].click();await tick();assert.equal(calls.find(c=>c.route.endsWith('set_favorite')).body.p_team_key,'infantil:male');assert.equal(d.querySelector('.coach-team h3').textContent,'Infantil masculino');
 const buttons=d.querySelectorAll('.coach-team-actions button');assert.equal(buttons[0].textContent,'Partido');assert.equal(buttons[1].textContent,'Asistencia');buttons[0].click();await tick();assert.equal(d.querySelector('#coachTeamDialog').open,true);assert.ok(d.querySelector('#coachTeamTitle').textContent.includes('Infantil masculino'));assert.equal(d.querySelector('#coachTeamMatchesTab').getAttribute('aria-current'),'page');assert.equal(d.querySelector('#coachMatchesSection').hidden,false);assert.ok(d.querySelector('#coachMatchesSection').textContent.includes('Calendario pendiente de vincular'));assert.equal(calls.find(c=>c.route.endsWith('coach_matches_185')).body.p_team_key,'infantil:male');assert.ok(!calls.some(c=>c.route.endsWith('coach_roster_182')),'Partido no consulta la plantilla');
 d.querySelector('#coachTeamBack').click();buttons[1].click();assert.equal(d.querySelector('#coachTeamAttendanceTab').getAttribute('aria-current'),'page');assert.equal(d.querySelector('#coachMatchesSection').hidden,true);
 d.querySelector('#coachTeamRosterTab').click();await tick();assert.equal(d.querySelectorAll('#coachRoster tr').length,2);assert.equal(d.querySelector('#coachRoster img'),null);assert.ok(!d.querySelector('#coachRoster').textContent.includes('NO EXPONER'));
 d.querySelector('#coachTeamBack').click();assert.equal(d.querySelector('#coachTeamDialog').open,false);assert.equal(d.body.style.overflow,'');
 d.querySelector('#coachTeamSearch').value='benja';d.querySelector('#coachTeamSearch').dispatchEvent(new w.Event('input'));assert.equal(d.querySelectorAll('.coach-team').length,1);
 let finish;hold=new Promise(resolve=>{finish=resolve;});d.querySelector('.coach-team-actions button').click();d.querySelector('#coachTeamRosterTab').click();await tick();session=null;await listener(null);finish({total:1,players:[{name:'Respuesta antigua',dorsal:9,dorsal_status:'assigned'}]});await tick();assert.equal(d.querySelector('#coachRoster').children.length,0);assert.equal(d.querySelector('#coachContent').hidden,true);assert.equal(d.querySelector('#coachTeamDialog').open,false);assert.equal(d.body.style.overflow,'');
 console.log('PASS ventana de equipo: Partido abre encuentros, Asistencia selecciona su pestaña, plantilla disponible y salida segura.');
}finally{dom.window.close();}})().catch(e=>{console.error(e.stack);process.exitCode=1;});
