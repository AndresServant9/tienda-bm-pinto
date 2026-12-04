(() => {
 'use strict';
 const auth=window.ClubAuth,$=id=>document.getElementById(id),make=(tag,text='')=>{const e=document.createElement(tag);e.textContent=text;return e;};
 if(!$('attendanceSection'))return;
 const rpc=(name,body)=>auth.authorized('/rest/v1/rpc/'+name,body);
 const today=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Madrid'});
 const dateLabel=value=>new Intl.DateTimeFormat('es-ES',{day:'2-digit',month:'2-digit'}).format(new Date(value+'T12:00:00'));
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
 function reset(){epoch++;historyRevision++;team=null;day=null;dirty=false;busy=false;historyBusy=false;toggles.clear();clearSummary();$('attendanceSection').hidden=true;$('attendancePlayers').replaceChildren();$('attendanceHistory').replaceChildren();$('attendanceHistoryNote').textContent='';message('');}
 function denied(error){if(error.status===401||error.status===403||error.code==='42501'){reset();window.dispatchEvent(new Event('coach:access-denied'));return true;}return false;}
 function controls(){
  for(const id of ['attendanceLoad','attendanceDate','attendanceAllPresent','attendanceAllAbsent'])$(id).disabled=busy;
  const date=$('attendanceDate').value;
  $('attendanceDayPrevious').disabled=busy||!date||date<=$('attendanceDate').min;
  $('attendanceDayNext').disabled=busy||!date||date>=$('attendanceDate').max;
  $('attendanceSave').disabled=busy||!day||!dirty;
  $('attendanceSave').textContent=busy?'Guardando…':'Guardar asistencia';
  for(const entry of toggles.values()){entry.button.disabled=busy;entry.note.disabled=busy;entry.noteButton.disabled=busy;}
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
   button.onclick=()=>{if(busy)return;player.present=!player.present;updateToggle(player);changed();};
   noteButton.onclick=()=>{noteLabel.hidden=!noteLabel.hidden;noteButton.setAttribute('aria-expanded',String(!noteLabel.hidden));if(!noteLabel.hidden)note.focus();};
   note.oninput=()=>{player.note=note.value;noteButton.textContent=player.note?'Editar nota':'Añadir nota';changed();};
   toggles.set(player.key,{button,status,note,noteButton});updateToggle(player);card.append(button,noteButton,noteLabel);$('attendancePlayers').append(card);
  }
  $('attendanceDate').value=day.date;
  $('attendanceSaved').textContent=day.saved_at?'Guardada el '+new Intl.DateTimeFormat('es-ES',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Madrid'}).format(new Date(day.saved_at)):'Lista nueva: marca quién ha asistido y guarda la asistencia.';
  count();
 }
 async function loadDay(date){
  if(!team||!date||!canLeave()){if(day)$('attendanceDate').value=day.date;return;}
  if(date<$('attendanceDate').min||date>$('attendanceDate').max){message('Elige un día de esta temporada, hasta hoy.',true);if(day)$('attendanceDate').value=day.date;controls();return;}
  $('attendanceDate').value=date;
  const token=++epoch,key=team.key;busy=true;day=null;dirty=false;$('attendancePlayers').replaceChildren();toggles.clear();$('attendanceSaved').textContent='';message('Consultando asistencia…');count();controls();
  try{const data=await rpc('bm_pinto_coach_attendance_day',{p_team_key:key,p_day:date});if(token!==epoch)return;if(!validDay(data))throw Error('Respuesta inválida');day=data;dirty=false;renderDay();message(data.version?'Puedes revisar o corregir esta asistencia.':'');}
  catch(error){if(token===epoch&&!denied(error)){message('No se pudo consultar la asistencia. Revisa la fecha y pulsa Consultar día.',true);}}
  finally{if(token===epoch){busy=false;controls();}}
 }
 async function save(){
  if(!day||!team||busy||!dirty)return;const token=epoch,key=team.key,payload=day.players.map(p=>({key:p.key,present:p.present,note:p.note}));busy=true;controls();message('Guardando asistencia…');
  try{const data=await rpc('bm_pinto_coach_save_attendance',{p_team_key:key,p_day:day.date,p_expected:day.version,p_players:payload});if(token!==epoch)return;if(!validDay(data))throw Error('Respuesta inválida');day=data;dirty=false;renderDay();message('Asistencia guardada.');}
  catch(error){if(token===epoch&&!denied(error)){message(error.status===409||error.code==='PT409'?'Otro entrenador ha guardado cambios o la plantilla ha cambiado. Conservamos tus marcas en pantalla; pulsa Consultar día para cargar la última versión antes de corregirla.':'No se confirmó el guardado. Conservamos tus marcas. Puedes reintentar; si ya se guardó, tendrás que volver a consultar el día.',true);}}
  finally{if(token===epoch){busy=false;controls();}}
 }
 function switchView(next){view=next;const history=next==='history';$('attendanceDayView').hidden=history;$('attendanceHistoryView').hidden=!history;$('attendanceDayTab').setAttribute('aria-pressed',String(!history));$('attendanceHistoryTab').setAttribute('aria-pressed',String(history));if(history)loadHistory();}
 function renderHistory(data){
  const container=$('attendanceHistory');container.replaceChildren();$('attendanceHistoryNote').textContent='';
  if(!Array.isArray(data?.sessions))throw Error('Respuesta inválida');
  if(!data.sessions.length){$('attendanceHistoryStatus').textContent='No hay asistencias guardadas en '+(historyMode==='week'?'esta semana.':'este mes.');return;}
  const sessions=data.sessions,rows=new Map();
  for(const session of sessions){for(const p of session.players){if(!rows.has(p.key))rows.set(p.key,{name:p.name,days:new Map()});rows.get(p.key).days.set(session.date,p);}}
  const sortedRows=[...rows].sort((a,b)=>a[1].name.localeCompare(b[1].name,'es'));
  const cleanName=value=>String(value).replace(/\s+/g,' ').trim();
  historySummary=['Asistencia · '+cleanName(team.name),data.periodLabel,'',...sortedRows.map(([,p])=>`${cleanName(p.name)} ${[...p.days.values()].filter(entry=>entry.present===true).length}/${p.days.size}`),'','Asistencias / sesiones registradas'].join('\n');
  $('attendanceCopy').disabled=false;if(dirty)$('attendanceCopyStatus').textContent='Tienes cambios sin guardar en el día: todavía no se incluyen en el resumen.';
  const table=make('table'),caption=make('caption','Asistencia · '+team.name),thead=make('thead'),header=make('tr');header.append(make('th','Jugador/a'));
  for(const session of sessions){const th=make('th'),button=make('button',dateLabel(session.date));th.scope='col';button.type='button';button.setAttribute('aria-label','Revisar asistencia del '+session.date);button.onclick=()=>{if(!canLeave())return;dirty=false;switchView('day');loadDay(session.date);};th.append(button);header.append(th);}
  thead.append(header);const tbody=make('tbody');
  for(const [key,player]of sortedRows){const tr=make('tr'),name=make('th'),copy=make('button',player.name);name.scope='row';copy.type='button';copy.className='attendance-player-copy';copy.setAttribute('aria-label','Ver calendario de asistencia de '+player.name);copy.setAttribute('aria-haspopup','dialog');
   copy.onclick=()=>window.dispatchEvent(new CustomEvent('coach:player-attendance',{detail:{player:{key,name:player.name},team:{key:team.key,name:team.name},season,from:data.from,to:data.to,sessions,opener:copy}}));name.append(copy);tr.append(name);
   for(const session of sessions){const td=make('td'),entry=player.days.get(session.date);if(!entry){td.textContent='—';td.setAttribute('aria-label','No figuraba en la lista de ese día');}else{td.dataset.present=String(entry.present);const text=entry.present?'Sí':'No';if(entry.note){const button=make('button',text+' · nota');button.type='button';button.className='attendance-cell-note';button.setAttribute('aria-label',player.name+', '+dateLabel(session.date)+': '+(entry.present?'presente':'ausente')+'. Ver nota');button.onclick=()=>{$('attendanceHistoryNote').textContent=player.name+' · '+dateLabel(session.date)+': '+entry.note;};td.append(button);}else td.textContent=text;}tr.append(td);}
   tbody.append(tr);
  }
  table.append(caption,thead,tbody);container.append(table);$('attendanceHistoryStatus').textContent=sessions.length+' días guardados. Desliza la tabla para ver todas las fechas.';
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
  clearSummary();const revision=++historyRevision,period=historyPeriod();if(!team||!period){historyBusy=false;$('attendanceHistoryLoad').disabled=false;$('attendanceHistory').replaceChildren();$('attendanceHistoryRange').textContent='';$('attendanceHistoryStatus').textContent='Elige una fecha o un mes válido.';return;}const token=epoch,key=team.key;historyBusy=true;$('attendanceHistoryLoad').disabled=true;$('attendanceHistoryStatus').dataset.error='false';$('attendanceHistoryStatus').textContent='Consultando historial…';$('attendanceHistory').replaceChildren();$('attendanceHistoryNote').textContent='';
  $('attendanceHistoryRange').textContent=historyMode==='week'?'Del '+dateLabel(period.from)+' al '+dateLabel(period.to):new Intl.DateTimeFormat('es-ES',{month:'long',year:'numeric'}).format(new Date(period.from+'T12:00:00'));
  $('attendanceWeekPrevious').disabled=historyMode==='week'&&period.from<=season+'-07-01';$('attendanceWeekNext').disabled=historyMode==='week'&&period.to>=(season+1)+'-06-30';
  try{const responses=await Promise.all(period.months.map(month=>rpc('bm_pinto_coach_attendance_history',{p_team_key:key,p_month:month+'-01'})));if(revision!==historyRevision||token!==epoch)return;
   if(responses.some(data=>!Array.isArray(data?.sessions)))throw Error('Respuesta inválida');
   const sessions=[...new Map(responses.flatMap(data=>data.sessions).filter(s=>s.date>=period.from&&(period.exclusive?s.date<period.to:s.date<=period.to)).map(s=>[s.date,s])).values()].sort((a,b)=>a.date.localeCompare(b.date));const fullDate=value=>new Intl.DateTimeFormat('es-ES',{dateStyle:'short'}).format(new Date(value+'T12:00:00'));renderHistory({sessions,from:period.from,to:period.exclusive?shiftDate(period.to,-1):period.to,periodLabel:historyMode==='week'?`Semana del ${fullDate(period.from)} al ${fullDate(period.to)}`:$('attendanceHistoryRange').textContent});}
  catch(error){if(revision===historyRevision&&token===epoch&&!denied(error)){$('attendanceHistoryStatus').dataset.error='true';$('attendanceHistoryStatus').textContent='No se pudo consultar el historial. Revisa el mes y vuelve a intentarlo.';}}
  finally{if(revision===historyRevision){historyBusy=false;$('attendanceHistoryLoad').disabled=false;}}
 }
 window.addEventListener('coach:clear',reset);
 window.addEventListener('coach:season',event=>{season=Number(String(event.detail).split('/')[0]);if(!Number.isInteger(season))return;$('attendanceDate').min=season+'-07-01';$('attendanceDate').max=[today(),(season+1)+'-06-30'].sort()[0];$('attendanceMonth').min=season+'-07';$('attendanceMonth').max=(season+1)+'-06';$('attendanceWeekDate').min=season+'-07-01';$('attendanceWeekDate').max=(season+1)+'-06-30';});
 window.addEventListener('coach:select-team',event=>{
  if(!canLeave()){event.preventDefault();return;}reset();team=event.detail.team;
  if(event.detail.mode!=='attendance')return;
  $('attendanceTitle').textContent=team.name;$('attendanceSection').hidden=false;
  const date=[today(),$('attendanceDate').max].filter(Boolean).sort()[0];$('attendanceDate').value=date;$('attendanceMonth').value=date.slice(0,7);$('attendanceWeekDate').value=date;setHistoryMode('week');switchView('day');loadDay(date);
  $('attendanceSection').scrollIntoView({block:'start',behavior:'smooth'});$('attendanceSection').focus({preventScroll:true});
 });
 window.addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue='';}});
 $('attendanceLoad').onclick=()=>loadDay($('attendanceDate').value);$('attendanceSave').onclick=save;
 $('attendanceDate').onchange=controls;
 for(const [id,delta]of [['attendanceDayPrevious',-1],['attendanceDayNext',1]])$(id).onclick=()=>{const date=$('attendanceDate').value;if(date&&!busy)loadDay(shiftDate(date,delta));};
 for(const [id,present]of [['attendanceAllPresent',true],['attendanceAllAbsent',false]])$(id).onclick=()=>{if(!day||busy)return;for(const player of day.players){player.present=present;updateToggle(player);}changed();};
 $('attendanceDayTab').onclick=()=>switchView('day');$('attendanceHistoryTab').onclick=()=>switchView('history');$('attendanceHistoryLoad').onclick=loadHistory;
 $('attendanceWeekMode').onclick=()=>{setHistoryMode('week');loadHistory();};$('attendanceMonthMode').onclick=()=>{setHistoryMode('month');loadHistory();};
 $('attendanceCopy').onclick=()=>copyAttendance(historySummary);
 $('attendanceWeekDate').onchange=$('attendanceMonth').onchange=loadHistory;
 for(const [id,delta]of [['attendanceWeekPrevious',-7],['attendanceWeekNext',7]])$(id).onclick=()=>{const period=historyPeriod();if(!period||!period.monday)return;const date=shiftDate(period.monday,delta);$('attendanceWeekDate').value=[season+'-07-01',date,(season+1)+'-06-30'].sort()[1];loadHistory();};
})();
