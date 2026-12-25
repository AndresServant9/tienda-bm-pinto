const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{JSDOM}=require('jsdom');
(async()=>{const root=path.resolve(__dirname,'..'),dom=new JSDOM(fs.readFileSync(path.join(root,'entrenadores.html'),'utf8'),{url:'https://example.test/entrenadores',runScripts:'outside-only'}),w=dom.window,d=w.document,tick=()=>new Promise(r=>setTimeout(r,5));
 w.HTMLElement.prototype.scrollIntoView=function(){};w.scrollTo=()=>{};w.confirm=()=>true;w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};w.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');this.dispatchEvent(new w.Event('close'));};let copied='',member=false,memberVersion=0,memberStart='2026-12-01',hold=null;
 Object.defineProperty(w.navigator,'clipboard',{value:{writeText:async text=>{copied=text;}}});
 const records=new Map(),original={key:'one',name:'Andres de ejemplo',dorsal:5,dorsal_status:'assigned',present:false,note:''},extra={key:'two',name:'Alevín habitual',dorsal:8,dorsal_status:'assigned',present:false,note:'',origin_team:'Alevín masculino'};
 const current=(date,kind)=>structuredClone(records.get(date+':'+kind)||{date,kind,team_key:'infantil:male',team_name:'Infantil masculino',version:0,saved_at:null,cancelled:false,cancel_reason:'',players:[original,...(member&&date>=memberStart?[extra]:[])]});
 let rosterCalls=0;
 const response=record=>({...structuredClone(record),pending_members:member&&record.date>=memberStart&&!record.cancelled&&!record.players.some(p=>p.key===extra.key)?[extra]:[]});
 w.ClubAuth={authorized:async(route,b)=>{if(hold)return hold;
  if(route.endsWith('attendance_session_182'))return response(current(b.p_day,b.p_kind));
  if(route.endsWith('save_session_183')){const record=current(b.p_day,b.p_kind);record.players=b.p_players.map(p=>({...([original,extra].find(x=>x.key===p.key)),...p}));record.version++;record.saved_at='2026-12-04T12:00:00Z';records.set(record.date+':'+record.kind,record);return response(record);}
  if(route.endsWith('cancel_session_182')){const record=current(b.p_day,b.p_kind);record.version++;record.cancelled=b.p_cancelled;record.cancel_reason=b.p_reason;records.set(record.date+':'+record.kind,record);return response(record);}
  if(route.endsWith('session_history_182'))return {sessions:[...records.values()].filter(s=>s.date.startsWith(b.p_month.slice(0,7))&&(b.p_kind==='all'||s.kind===b.p_kind)&&(b.p_include_cancelled||!s.cancelled)).map(s=>({...structuredClone(s),id:s.date+':'+s.kind}))};
  if(route.endsWith('coach_roster_182')){rosterCalls++;return {total:member?2:1,players:[original,...(member?[{...extra,extra:true,member_version:memberVersion}]:[])]};}
  if(route.endsWith('coach_player_teams_183'))return [{key:'infantil:male',name:'Infantil masculino',player_key:'one'}];
  if(route.endsWith('find_players_182'))return [{...extra,member_version:memberVersion,already_added:member}];
  if(route.endsWith('set_member_182')){member=b.p_enabled;memberStart=b.p_start_date;return {active:member,version:++memberVersion};}
  throw Error(route);
 }};
 const click=id=>d.getElementById(id).click(),change=(id,value)=>{const el=d.getElementById(id);el.value=value;el.dispatchEvent(new w.Event('change'));};
 try{
  for(const file of ['asistencia-jugador.js','asistencia.js','plantillas-entrenadores.js'])w.eval(fs.readFileSync(path.join(root,file),'utf8'));
  w.dispatchEvent(new w.CustomEvent('coach:season',{detail:'2026/2027'}));w.dispatchEvent(new w.CustomEvent('coach:select-team',{cancelable:true,detail:{mode:'attendance',team:{key:'infantil:male',name:'Infantil masculino'}}}));await tick();
  const date=d.querySelector('#attendanceDate').value;click('attendanceAllPresent');click('attendanceSave');await tick();change('attendanceKind','match');await tick();assert.equal(d.querySelector('#attendanceKind').value,'match');click('attendanceAllAbsent');click('attendanceSave');await tick();
  assert.equal(rosterCalls,0,'Guardar dos sesiones no debe volver a pedir la plantilla');
  assert.equal(records.size,2);click('attendanceHistoryTab');await tick();assert.equal(d.querySelectorAll('#attendanceHistory thead button').length,2);assert.ok(d.querySelector('#attendanceTeamStats').textContent.includes('50 %'));click('attendanceCopy');await tick();assert.ok(copied.includes('Andres de ejemplo 1/2'));
  d.querySelector('.attendance-player-copy').click();await tick();assert.equal(d.querySelector('.player-attendance-day[data-date="'+date+'"]').dataset.state,'mixed');assert.ok(d.querySelector('#playerAttendanceStats').textContent.includes('50 %'));change('playerAttendanceKind','match');await tick();assert.ok(d.querySelector('#playerAttendanceStats').textContent.includes('0 %'));click('playerAttendanceClose');
  click('attendanceDayTab');d.querySelector('#attendanceCancelReason').value='Guardado de prueba incorrecto';click('attendanceCancel');await tick();assert.equal(d.querySelector('#attendanceCancelled').hidden,false);assert.equal(d.querySelector('#attendanceAllPresent').disabled,true);click('attendanceHistoryTab');await tick();assert.equal(d.querySelectorAll('#attendanceHistory thead button').length,1);assert.ok(d.querySelector('#attendanceTeamStats').textContent.includes('100 %'));assert.equal(d.querySelector('#attendanceCancelledSessions').hidden,false);
  d.querySelector('#attendanceCancelledList button').click();await tick();click('attendanceRestore');await tick();click('attendanceHistoryTab');await tick();assert.equal(d.querySelectorAll('#attendanceHistory thead button').length,2);
  click('attendanceManageTeam');await tick();
  d.querySelector('#coachMemberQuery').value='alevin';d.querySelector('#coachMemberStart').value='2026-12-01';click('coachMemberSearch');await tick();d.querySelector('#coachMemberResults button').click();await tick();assert.equal(member,true);assert.ok(d.querySelector('#coachMemberCurrent').textContent.includes('Alevín habitual'));
  click('attendanceDayTab');
  const currentCalls=rosterCalls;
  d.querySelector('#attendanceDate').value=date;
  change('attendanceKind','training');await tick();
  assert.equal(d.querySelectorAll('.attendance-toggle').length,1);
  assert.equal(d.querySelector('#attendanceIncludeMembers').hidden,false);
  assert.ok(d.querySelector('#attendanceIncludeHelp').textContent.includes(extra.name));
  click('attendanceIncludeMembers');await tick();
  assert.equal(d.querySelectorAll('.attendance-toggle').length,2);
  assert.equal(records.get(date+':training').players.length,1,'Incluir espera al guardado explícito');
  click('attendanceSave');await tick();
  assert.equal(records.get(date+':training').players.length,2);
  assert.equal(d.querySelector('#attendanceIncludeMembers').hidden,true);
  assert.equal(rosterCalls,currentCalls,'Las incorporaciones llegan con la sesión');
  d.querySelector('#attendanceDate').value='2026-12-03';click('attendanceLoad');await tick();assert.equal(d.querySelectorAll('.attendance-toggle').length,2);[...d.querySelectorAll('#coachMemberCurrent button')].find(b=>b.textContent==='Quitar de este equipo').click();await tick();assert.equal(member,false);assert.equal(d.querySelectorAll('.attendance-toggle').length,1);
  let release;hold=new Promise(r=>{release=r;});click('coachMemberSearch');await tick();w.dispatchEvent(new w.Event('coach:clear'));release([{...extra}]);await tick();assert.equal(d.querySelector('#coachMembersSection').hidden,true);assert.equal(d.querySelector('#coachMemberResults').children.length,0);
  console.log('PASS 182 UI: dos sesiones por día, filtros y porcentajes, calendario parcial, cancelación recuperable y jugadores habituales persistentes.');
 }finally{w.close();}
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
