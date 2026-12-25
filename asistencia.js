(() => {
 'use strict';
 const auth=window.ClubAuth,$=id=>document.getElementById(id),make=(tag,text='')=>{const e=document.createElement(tag);e.textContent=text;return e;};
 if(!$('attendanceSection'))return;
 const rpc=(name,body)=>auth.authorized('/rest/v1/rpc/'+name,body);
 const today=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Madrid'});
 const dateLabel=value=>new Intl.DateTimeFormat('es-ES',{day:'2-digit',month:'2-digit'}).format(new Date(value+'T12:00:00'));
 const kindLabel=kind=>kind==='match'?'Partido':'Entrenamiento',sessionId=s=>s.id||s.date+':'+(s.kind||'training');
 let team=null,season=null,day=null,dirty=false,busy=false,epoch=0,historyRevision=0,historyBusy=false,view='day',historyMode='week',historySummary=null;
 const toggles=new Map();
 function message(text,error=false){$('attendanceStatus').textContent=text;$('attendanceStatus').dataset.error=String(error);}
 function canLeave(){return !busy&&(!dirty||window.confirm('Hay cambios de asistencia sin guardar. ¿Quieres descartarlos?'));}
 function clearSummary(){historySummary=null;$('attendanceCopy').disabled=true;$('attendanceCopyStatus').textContent='';$('attendanceCopyFallback').hidden=true;$('attendanceCopyText').value='';}
 async function copyAttendance(text,success='Resumen copiado. Ya puedes pegarlo en WhatsApp.'){
  if(!text||historyBusy)return;const revision=historyRevision;$('attendanceCopyFallback').hidden=true;$('attendanceCopyText').value='';
  try{await navigator.clipboard.writeText(text);if(revision===historyRevision)$('attendanceCopyStatus').textContent=success;}
  catch{if(revision!==historyRevision)return;$('attendanceCopyStatus').textContent='Selecciona y copia el resumen de abajo para pegarlo en WhatsApp.';$('attendanceCopyText').value=text;$('attendanceCopyFallback').hidden=false;$('attendanceCopyText').focus();$('attendanceCopyText').select();}
 }
 function reset(){epoch++;historyRevision++;team=null;day=null;dirty=false;busy=false;historyBusy=false;toggles.clear();clearSummary();$('attendanceSection').hidden=true;$('attendancePlayers').replaceChildren();$('attendanceHistory').replaceChildren();$('attendanceTeamStats').replaceChildren();$('attendanceEvolution').replaceChildren();$('attendanceCancelledList').replaceChildren();$('attendanceHistoryNote').textContent='';message('');}
 function denied(error){if(error.status===401||error.status===403||error.code==='42501'){reset();window.dispatchEvent(new Event('coach:access-denied'));return true;}return false;}
 function controls(){
  for(const id of ['attendanceLoad','attendanceDate','attendanceKind'])$(id).disabled=busy;
  for(const id of ['attendanceAllPresent','attendanceAllAbsent'])$(id).disabled=busy||!day||Boolean(day.cancelled);
  const date=$('attendanceDate').value;
  $('attendanceDayPrevious').disabled=busy||!date||date<=$('attendanceDate').min;
  $('attendanceDayNext').disabled=busy||!date||date>=$('attendanceDate').max;
  $('attendanceSave').disabled=busy||!day||!dirty||Boolean(day?.cancelled);
  $('attendanceCancel').disabled=$('attendanceRestore').disabled=busy;$('attendanceIncludeMembers').disabled=busy||!day||Boolean(day?.cancelled);
  $('attendanceSave').textContent=busy?(day?'Guardando…':'Consultando…'):'Guardar asistencia';
  for(const entry of toggles.values()){entry.button.disabled=busy||Boolean(day?.cancelled);entry.note.disabled=busy;entry.note.readOnly=Boolean(day?.cancelled);entry.noteButton.disabled=busy;}
 }
 function count(){if(!day){$('attendanceCount').textContent='';return;}const present=day.players.filter(p=>p.present).length,absent=day.players.length-present;$('attendanceCount').textContent=`${present} ${present===1?'presente':'presentes'} · ${absent} ${absent===1?'ausente':'ausentes'}`;controls();}
 function changed(){dirty=true;message('Cambios sin guardar.');count();}
 function updateToggle(player){const {button,status}=toggles.get(player.key);button.dataset.present=String(player.present);button.setAttribute('aria-pressed',String(player.present));status.textContent=player.present?'✓ Presente':'Ausente';button.setAttribute('aria-label',`${player.name}: ${player.present?'presente':'ausente'}. Toca para cambiar.`);}
 function validDay(data){return data&&Array.isArray(data.players)&&data.players.length>0&&Number.isInteger(data.version)&&data.players.every(p=>typeof p.key==='string'&&typeof p.name==='string'&&typeof p.present==='boolean'&&typeof p.note==='string');}
 function renderDay(){
  $('attendancePlayers').replaceChildren();toggles.clear();
  for(const player of day.players){
   const card=make('article');card.className='attendance-player';const button=make('button');button.type='button';button.className='attendance-toggle';
   const number=make('span',player.dorsal==null?'—':String(player.dorsal));number.className='attendance-number';number.setAttribute('aria-hidden','true');
   const name=make('span',player.name);name.className='attendance-name';const status=make('span');status.className='attendance-state';button.append(number,name,status);
   const noteButton=make('button',player.note?'Editar nota':'Añadir nota');noteButton.type='button';noteButton.className='attendance-note-button';noteButton.setAttribute('aria-label','Añadir o editar nota de '+player.name);noteButton.setAttribute('aria-expanded','false');
   const noteLabel=make('label','Nota opcional · máximo 500 caracteres');noteLabel.className='attendance-note';noteLabel.hidden=true;
   const note=make('textarea');note.maxLength=500;note.value=player.note;note.setAttribute('aria-label','Nota de '+player.name);noteLabel.append(note);
   button.onclick=()=>{if(busy||day.cancelled)return;player.present=!player.present;updateToggle(player);changed();};
   noteButton.onclick=()=>{noteLabel.hidden=!noteLabel.hidden;noteButton.setAttribute('aria-expanded',String(!noteLabel.hidden));if(!noteLabel.hidden)note.focus();};
   note.oninput=()=>{if(day.cancelled)return;player.note=note.value;noteButton.textContent=player.note?'Editar nota':'Añadir nota';changed();};
   toggles.set(player.key,{button,status,note,noteButton});updateToggle(player);card.append(button,noteButton,noteLabel);$('attendancePlayers').append(card);
  }
  $('attendanceDate').value=day.date;
  $('attendanceKind').value=day.kind||'training';$('attendanceCancelled').hidden=!day.cancelled;$('attendanceCancelled').textContent=day.cancelled?'Sesión cancelada: '+day.cancel_reason+'. No cuenta en las estadísticas.':'';
  $('attendanceCancelControls').hidden=!day.version||Boolean(day.cancelled);$('attendanceCancelControls').open=false;$('attendanceRestore').hidden=!day.cancelled;
  $('attendanceSaved').textContent=kindLabel(day.kind)+' · '+(day.saved_at?'Guardada el '+new Intl.DateTimeFormat('es-ES',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Madrid'}).format(new Date(day.saved_at)):'Lista nueva: marca quién ha asistido y guarda la asistencia.');
  $('attendanceIncludeMembers').hidden=true;$('attendanceIncludeHelp').hidden=true;
  count();
 }
 async function loadDay(date,kind=$('attendanceKind').value){
  if(!team||!date||!canLeave()){if(day){$('attendanceDate').value=day.date;$('attendanceKind').value=day.kind||'training';}return;}
  if(date<$('attendanceDate').min||date>$('attendanceDate').max){message('Elige un día de esta temporada, hasta hoy.',true);if(day)$('attendanceDate').value=day.date;controls();return;}
  $('attendanceDate').value=date;$('attendanceKind').value=kind;
  const token=++epoch,key=team.key;busy=true;day=null;dirty=false;$('attendancePlayers').replaceChildren();toggles.clear();$('attendanceSaved').textContent='';$('attendanceCancelled').hidden=true;$('attendanceCancelControls').hidden=true;$('attendanceRestore').hidden=true;$('attendanceIncludeMembers').hidden=true;$('attendanceIncludeHelp').hidden=true;message('Consultando asistencia…');count();controls();
  try{const data=await rpc('bm_pinto_coach_attendance_session_182',{p_team_key:key,p_day:date,p_kind:kind});if(token!==epoch)return;if(!validDay(data))throw Error('Respuesta inválida');day=data;dirty=false;renderDay();checkMissingMembers();message(data.cancelled?'Recupera la sesión si quieres que vuelva a contar.':data.version?'Puedes revisar o corregir esta asistencia.':'');}
  catch(error){if(token===epoch&&!denied(error)){message('No se pudo consultar la asistencia. Revisa la fecha y pulsa Consultar día.',true);}}
  finally{if(token===epoch){busy=false;controls();}}
 }
 async function save(){
  if(!day||!team||busy||!dirty||day.cancelled)return;const token=epoch,key=team.key,payload=day.players.map(p=>({key:p.key,present:p.present,note:p.note}));busy=true;controls();message('Guardando asistencia…');
  try{const data=await rpc('bm_pinto_coach_save_session_183',{p_team_key:key,p_day:day.date,p_kind:day.kind||'training',p_expected:day.version,p_players:payload});if(token!==epoch)return;if(!validDay(data))throw Error('Respuesta inválida');day=data;dirty=false;renderDay();checkMissingMembers();message('Asistencia guardada.');}
  catch(error){if(token===epoch&&!denied(error)){message(error.status===409||error.code==='PT409'?'Otro entrenador ha guardado cambios o la plantilla ha cambiado. Conservamos tus marcas en pantalla; pulsa Consultar día para cargar la última versión antes de corregirla.':'No se confirmó el guardado. Conservamos tus marcas. Puedes reintentar; si ya se guardó, tendrás que volver a consultar el día.',true);}}
  finally{if(token===epoch){busy=false;controls();}}
 }
 // El servidor incluye solo las incorporaciones pendientes. Para instalaciones
 // anteriores, consultar la plantilla por páginas hasta completar el despliegue.
 async function missingMembers(refresh=false){
  const current=day,key=team.key,token=epoch;
  let candidates=current.pending_members;
  if(refresh&&Array.isArray(candidates)){
   const updated=await rpc('bm_pinto_coach_attendance_session_182',{p_team_key:key,p_day:current.date,p_kind:current.kind||'training'});
   if(token!==epoch||day!==current)return null;
   if(!validDay(updated)||updated.version!==current.version||updated.cancelled)throw Error('Sesión modificada');
   candidates=updated.pending_members;
  }
  if(!Array.isArray(candidates)){
   candidates=[];
   let offset=0;
   while(offset<1000){
    const data=await rpc('bm_pinto_coach_roster_182',{p_team_key:key,p_offset:offset,p_limit:100});
    if(token!==epoch||day!==current)return null;
    if(!Array.isArray(data.players)||!Number.isInteger(data.total))throw Error('Datos inválidos');
    candidates.push(...data.players.filter(p=>p.extra&&p.start_date&&p.start_date<=current.date));
    offset+=data.players.length;
    if(!data.players.length||offset>=data.total)break;
   }
  }
  const saved=new Set(current.players.map(p=>p.key));
  return candidates.filter(p=>!saved.has(p.key));
 }
 let memberCheck=0;
 async function checkMissingMembers(refresh=false){
  if(!day?.version||!team||day.cancelled)return;
  const session=day,request=++memberCheck;
  try{
   const missing=await missingMembers(refresh);
   if(!missing||session!==day||request!==memberCheck)return;
   $('attendanceIncludeMembers').hidden=!missing.length;
   $('attendanceIncludeHelp').hidden=!missing.length;
   $('attendanceIncludeHelp').textContent=missing.length?'Faltan jugadores habituales en esta lista: '+missing.map(p=>p.name).join(', ')+'. Puedes incluirlos, revisar sus marcas y guardar.':'';
  }catch(error){
   if(session!==day||request!==memberCheck)return;
   if(!denied(error)){
    $('attendanceIncludeMembers').hidden=false;
    $('attendanceIncludeHelp').hidden=false;
    $('attendanceIncludeHelp').textContent='No se pudo comprobar si faltan jugadores habituales. Pulsa Incluir jugadores añadidos para reintentar.';
   }
  }
 }
 async function includeMembers(){
  if(!day?.version||!team||busy||day.cancelled)return;
  const token=epoch;
  memberCheck++;
  busy=true;controls();message('Consultando jugadores incorporados…');
  try{
   const additions=await missingMembers(true);
   if(token!==epoch||!additions)return;
   if(!additions.length){
    $('attendanceIncludeMembers').hidden=true;
    $('attendanceIncludeHelp').hidden=true;
    message('No hay jugadores añadidos pendientes para esta fecha. Revisa su fecha de incorporación en Gestionar jugadores habituales.');
    return;
   }
   if(window.confirm('Incluir en esta sesión: '+additions.map(p=>p.name).join(', ')+'. Revisa si asistieron y guarda los cambios.')){
    day.players.push(...additions.map(p=>({key:p.key,name:p.name,dorsal:p.dorsal,present:false,note:''})));
    renderDay();dirty=true;message('Jugadores incluidos sin guardar. Marca quién asistió y guarda la asistencia.');
   }else message('La lista se mantiene sin cambios.');
  }catch(error){
   if(token===epoch&&!denied(error))message('No se pudo actualizar la lista. Consulta de nuevo la sesión antes de añadir jugadores.',true);
  }finally{if(token===epoch){busy=false;controls();}}
 }
 async function cancelSession(cancelled){
  if(!day?.version||!team||busy)return;const reason=cancelled?$('attendanceCancelReason').value.trim():'Recuperación de sesión cancelada';if(!reason){message('Indica el motivo de la cancelación.',true);return;}
  if(dirty&&!window.confirm('Se cambiará la sesión guardada y se descartarán las marcas sin guardar. ¿Continuar?'))return;
  const token=epoch;busy=true;controls();message(cancelled?'Cancelando sesión…':'Recuperando sesión…');
  try{const data=await rpc('bm_pinto_coach_cancel_session_182',{p_team_key:team.key,p_day:day.date,p_kind:day.kind||'training',p_expected:day.version,p_cancelled:cancelled,p_reason:reason});if(token!==epoch)return;if(!validDay(data))throw Error('Respuesta inválida');day=data;dirty=false;renderDay();checkMissingMembers();message(cancelled?'Sesión cancelada. Su registro se conserva y no cuenta en las estadísticas.':'Sesión recuperada. Vuelve a contar en las estadísticas.');}
  catch(error){if(token===epoch&&!denied(error))message('No se confirmó el cambio. Consulta de nuevo la sesión antes de repetirlo.',true);}finally{if(token===epoch){busy=false;controls();}}
 }
 function openSession(session){if(!canLeave())return;dirty=false;switchView('day');loadDay(session.date,session.kind||'training');}
 function renderTeamSummary(sessions){
  const players=sessions.flatMap(s=>s.players),present=players.filter(p=>p.present===true).length,percent=players.length?Math.round(present*100/players.length):0;$('attendanceTeamStats').replaceChildren();
  for(const [title,value]of [['Sesiones',sessions.length],['Asistencias',present],['Ausencias',players.length-present],['Asistencia media',players.length?percent+' %':'—']]){const card=make('div');card.append(make('strong',String(value)),make('span',title));$('attendanceTeamStats').append(card);}
  const weeks=new Map();for(const session of sessions){const weekday=new Date(session.date+'T12:00:00Z').getUTCDay(),monday=shiftDate(session.date,-((weekday+6)%7));if(!weeks.has(monday))weeks.set(monday,{sessions:0,present:0,total:0});const week=weeks.get(monday);week.sessions++;week.total+=session.players.length;week.present+=session.players.filter(p=>p.present===true).length;}
  $('attendanceEvolution').replaceChildren();$('attendanceEvolutionSection').hidden=!weeks.size;
  for(const [monday,week]of [...weeks].sort((a,b)=>a[0].localeCompare(b[0]))){const value=week.total?Math.round(100*week.present/week.total):0,row=make('div');row.className='attendance-evolution-row';row.append(make('span',dateLabel(monday)+'–'+dateLabel(shiftDate(monday,6))+' · '+week.sessions+' sesiones'));const meter=make('meter');meter.min=0;meter.max=100;meter.value=value;meter.setAttribute('aria-label','Asistencia media de la semana: '+value+' %');row.append(meter,make('strong',value+' %'));$('attendanceEvolution').append(row);}
 }
 function switchView(next){view=next;const history=next==='history';$('attendanceDayView').hidden=history;$('attendanceHistoryView').hidden=!history;$('attendanceDayTab').setAttribute('aria-pressed',String(!history));$('attendanceHistoryTab').setAttribute('aria-pressed',String(history));if(history)loadHistory();}
 function renderHistory(data){
  const container=$('attendanceHistory');container.replaceChildren();$('attendanceHistoryNote').textContent='';
  if(!Array.isArray(data?.sessions))throw Error('Respuesta inválida');
  const sessions=data.sessions.filter(s=>!s.cancelled),cancelled=data.sessions.filter(s=>s.cancelled),rows=new Map();renderTeamSummary(sessions);
  $('attendanceCancelledSessions').hidden=!cancelled.length;$('attendanceCancelledTitle').textContent='Sesiones canceladas ('+cancelled.length+')';$('attendanceCancelledList').replaceChildren();for(const session of cancelled){const row=make('div');row.className='coach-member-result';row.append(make('span',dateLabel(session.date)+' · '+kindLabel(session.kind)+' · '+session.cancel_reason));const open=make('button','Revisar o recuperar');open.type='button';open.className='secondary';open.onclick=()=>openSession(session);row.append(open);$('attendanceCancelledList').append(row);}
  if(!sessions.length){$('attendanceHistoryStatus').textContent='No hay asistencias activas guardadas en '+(historyMode==='week'?'esta semana.':'este mes.');return;}
  for(const session of sessions){for(const p of session.players){if(!rows.has(p.key))rows.set(p.key,{name:p.name,days:new Map()});rows.get(p.key).days.set(sessionId(session),p);}}
  const sortedRows=[...rows].sort((a,b)=>a[1].name.localeCompare(b[1].name,'es'));
  const cleanName=value=>String(value).replace(/\s+/g,' ').trim();
  historySummary=['Asistencia · '+cleanName(team.name),data.periodLabel,'',...sortedRows.map(([,p])=>`${cleanName(p.name)} ${[...p.days.values()].filter(entry=>entry.present===true).length}/${p.days.size}`),'','Asistencias / sesiones registradas'].join('\n');
  $('attendanceCopy').disabled=false;if(dirty)$('attendanceCopyStatus').textContent='Tienes cambios sin guardar en el día: todavía no se incluyen en el resumen.';
  const table=make('table'),caption=make('caption','Asistencia · '+team.name),thead=make('thead'),header=make('tr');header.append(make('th','Jugador/a'));
  for(const session of sessions){const th=make('th'),button=make('button',dateLabel(session.date)+' · '+(session.kind==='match'?'Partido':'Entr.'));th.scope='col';button.type='button';button.setAttribute('aria-label','Revisar '+kindLabel(session.kind)+' del '+session.date);button.onclick=()=>openSession(session);th.append(button);header.append(th);}
  thead.append(header);const tbody=make('tbody');
  for(const [key,player]of sortedRows){const tr=make('tr'),name=make('th'),copy=make('button',player.name);name.scope='row';copy.type='button';copy.className='attendance-player-copy';copy.setAttribute('aria-label','Ver calendario de asistencia de '+player.name);copy.setAttribute('aria-haspopup','dialog');
   copy.onclick=()=>window.dispatchEvent(new CustomEvent('coach:player-attendance',{detail:{player:{key,name:player.name},team:{key:team.key,name:team.name},season,from:data.from,to:data.to,kind:$('attendanceHistoryKind').value,sessions,opener:copy}}));name.append(copy);tr.append(name);
   for(const session of sessions){const td=make('td'),entry=player.days.get(sessionId(session));if(!entry){td.textContent='—';td.setAttribute('aria-label','No figuraba en la lista de esa sesión');}else{td.dataset.present=String(entry.present);const text=entry.present?'Sí':'No';if(entry.note){const button=make('button',text+' · nota');button.type='button';button.className='attendance-cell-note';button.setAttribute('aria-label',player.name+', '+dateLabel(session.date)+': '+(entry.present?'presente':'ausente')+'. Ver nota');button.onclick=()=>{$('attendanceHistoryNote').textContent=player.name+' · '+dateLabel(session.date)+' · '+kindLabel(session.kind)+': '+entry.note;};td.append(button);}else td.textContent=text;}tr.append(td);}
   tbody.append(tr);
  }
  table.append(caption,thead,tbody);container.append(table);$('attendanceHistoryStatus').textContent=sessions.length+' sesiones activas. '+sessions.filter(s=>s.kind!=='match').length+' entrenamientos · '+sessions.filter(s=>s.kind==='match').length+' partidos. Desliza para ver todas las fechas.';
 }
 const shiftDate=(value,days)=>{const date=new Date(value+'T12:00:00Z');date.setUTCDate(date.getUTCDate()+days);return date.toISOString().slice(0,10);};
 function historyPeriod(){
  const month=$('attendanceMonth').value,anchor=$('attendanceWeekDate').value;
  if(historyMode==='month'){
   if(!/^\d{4}-\d{2}$/.test(month))return null;
   return {from:month+'-01',to:shiftDate(month+'-01',32).slice(0,7)+'-01',months:[month],exclusive:true};
  }
  if(!/^\d{4}-\d{2}-\d{2}$/.test(anchor))return null;
  const weekday=new Date(anchor+'T12:00:00Z').getUTCDay(),monday=shiftDate(anchor,-((weekday+6)%7)),sunday=shiftDate(monday,6);
  const from=[monday,season+'-07-01'].sort().at(-1),to=[sunday,(season+1)+'-06-30'].sort()[0];
  if(from>to)return null;
  return {from,to,months:[...new Set([from.slice(0,7),to.slice(0,7)])],exclusive:false,monday};
 }
 function setHistoryMode(mode){historyMode=mode;$('attendanceWeekMode').setAttribute('aria-pressed',String(mode==='week'));$('attendanceMonthMode').setAttribute('aria-pressed',String(mode==='month'));$('attendanceWeekControls').hidden=mode!=='week';$('attendanceMonthControls').hidden=mode!=='month';}
 async function loadHistory(){
  clearSummary();$('attendanceTeamStats').replaceChildren();$('attendanceEvolution').replaceChildren();$('attendanceEvolutionSection').hidden=true;$('attendanceCancelledList').replaceChildren();$('attendanceCancelledSessions').hidden=true;const revision=++historyRevision,period=historyPeriod();if(!team||!period){historyBusy=false;$('attendanceHistoryLoad').disabled=false;$('attendanceHistory').replaceChildren();$('attendanceHistoryRange').textContent='';$('attendanceHistoryStatus').textContent='Elige una fecha o un mes válido.';return;}const token=epoch,key=team.key;historyBusy=true;$('attendanceHistoryLoad').disabled=true;$('attendanceHistoryStatus').dataset.error='false';$('attendanceHistoryStatus').textContent='Consultando historial…';$('attendanceHistory').replaceChildren();$('attendanceHistoryNote').textContent='';
  $('attendanceHistoryRange').textContent=historyMode==='week'?'Del '+dateLabel(period.from)+' al '+dateLabel(period.to):new Intl.DateTimeFormat('es-ES',{month:'long',year:'numeric'}).format(new Date(period.from+'T12:00:00'));
  $('attendanceWeekPrevious').disabled=historyMode==='week'&&period.from<=season+'-07-01';$('attendanceWeekNext').disabled=historyMode==='week'&&period.to>=(season+1)+'-06-30';
  try{const responses=await Promise.all(period.months.map(month=>rpc('bm_pinto_coach_session_history_182',{p_team_key:key,p_month:month+'-01',p_kind:$('attendanceHistoryKind').value,p_include_cancelled:true})));if(revision!==historyRevision||token!==epoch)return;
   if(responses.some(data=>!Array.isArray(data?.sessions)))throw Error('Respuesta inválida');
   const sessions=[...new Map(responses.flatMap(data=>data.sessions).filter(s=>s.date>=period.from&&(period.exclusive?s.date<period.to:s.date<=period.to)).map(s=>[sessionId(s),{...s,id:sessionId(s),kind:s.kind||'training'}])).values()].sort((a,b)=>sessionId(a).localeCompare(sessionId(b)));const fullDate=value=>new Intl.DateTimeFormat('es-ES',{dateStyle:'short'}).format(new Date(value+'T12:00:00'));renderHistory({sessions,from:period.from,to:period.exclusive?shiftDate(period.to,-1):period.to,periodLabel:(historyMode==='week'?`Semana del ${fullDate(period.from)} al ${fullDate(period.to)}`:$('attendanceHistoryRange').textContent)+' · '+$('attendanceHistoryKind').selectedOptions[0].textContent});}
  catch(error){if(revision===historyRevision&&token===epoch&&!denied(error)){$('attendanceHistoryStatus').dataset.error='true';$('attendanceHistoryStatus').textContent='No se pudo consultar el historial. Revisa el mes y vuelve a intentarlo.';}}
  finally{if(revision===historyRevision){historyBusy=false;$('attendanceHistoryLoad').disabled=false;}}
 }
 window.addEventListener('coach:leave-team',event=>{if(!canLeave())event.preventDefault();});
 window.addEventListener('coach:clear',reset);
 window.addEventListener('coach:season',event=>{season=Number(String(event.detail).split('/')[0]);if(!Number.isInteger(season))return;$('attendanceDate').min=season+'-07-01';$('attendanceDate').max=[today(),(season+1)+'-06-30'].sort()[0];$('attendanceMonth').min=season+'-07';$('attendanceMonth').max=(season+1)+'-06';$('attendanceWeekDate').min=season+'-07-01';$('attendanceWeekDate').max=(season+1)+'-06-30';});
 window.addEventListener('coach:select-team',event=>{
  if(!canLeave()){event.preventDefault();return;}reset();team=event.detail.team;
  if(event.detail.mode!=='attendance')return;
  $('attendanceTitle').textContent=team.name;$('attendanceSection').hidden=false;
  const date=[today(),$('attendanceDate').max].filter(Boolean).sort()[0];$('attendanceKind').value='training';$('attendanceHistoryKind').value='all';$('attendanceDate').value=date;$('attendanceMonth').value=date.slice(0,7);$('attendanceWeekDate').value=date;setHistoryMode('week');switchView('day');loadDay(date);
  $('attendanceSection').scrollIntoView({block:'start',behavior:'smooth'});$('attendanceSection').focus({preventScroll:true});
 });
 window.addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue='';}});
 $('attendanceIncludeMembers').onclick=includeMembers;
 $('attendanceLoad').onclick=()=>loadDay($('attendanceDate').value);$('attendanceSave').onclick=save;
 $('attendanceDate').onchange=controls;
 $('attendanceKind').onchange=()=>loadDay($('attendanceDate').value);
 $('attendanceCancel').onclick=()=>cancelSession(true);$('attendanceRestore').onclick=()=>cancelSession(false);$('attendanceHistoryKind').onchange=loadHistory;
 window.addEventListener('coach:roster-changed',event=>{if(team?.key===event.detail?.team_key&&!dirty&&!busy){if(day?.version===0)loadDay(day.date,day.kind||'training');else checkMissingMembers(true);}});
 for(const [id,delta]of [['attendanceDayPrevious',-1],['attendanceDayNext',1]])$(id).onclick=()=>{const date=$('attendanceDate').value;if(date&&!busy)loadDay(shiftDate(date,delta));};
 for(const [id,present]of [['attendanceAllPresent',true],['attendanceAllAbsent',false]])$(id).onclick=()=>{if(!day||busy||day.cancelled)return;for(const player of day.players){player.present=present;updateToggle(player);}changed();};
 $('attendanceDayTab').onclick=()=>switchView('day');$('attendanceHistoryTab').onclick=()=>switchView('history');$('attendanceHistoryLoad').onclick=loadHistory;
 $('attendanceWeekMode').onclick=()=>{setHistoryMode('week');loadHistory();};$('attendanceMonthMode').onclick=()=>{setHistoryMode('month');loadHistory();};
 $('attendanceCopy').onclick=()=>copyAttendance(historySummary);
 $('attendanceWeekDate').onchange=$('attendanceMonth').onchange=loadHistory;
 for(const [id,delta]of [['attendanceWeekPrevious',-7],['attendanceWeekNext',7]])$(id).onclick=()=>{const period=historyPeriod();if(!period||!period.monday)return;const date=shiftDate(period.monday,delta);$('attendanceWeekDate').value=[season+'-07-01',date,(season+1)+'-06-30'].sort()[1];loadHistory();};
})();
