(() => {
 'use strict';
 const $=id=>document.getElementById(id),dialog=$('playerAttendanceDialog');if(!dialog)return;
 const make=(tag,text='')=>{const node=document.createElement(tag);node.textContent=text;return node;};
 const iso=date=>date.toISOString().slice(0,10),date=value=>new Date(value+'T12:00:00Z');
 const label=value=>new Intl.DateTimeFormat('es-ES',{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'UTC'}).format(date(value));
 const fullLabel=value=>new Intl.DateTimeFormat('es-ES',{weekday:'long',day:'2-digit',month:'2-digit',year:'numeric',timeZone:'UTC'}).format(date(value));
 const monthLabel=value=>new Intl.DateTimeFormat('es-ES',{month:'long',year:'numeric',timeZone:'UTC'}).format(date(value+'-01'));
 const clean=value=>String(value).replace(/\s+/g,' ').trim();
 const kindLabel=kind=>kind==='match'?'Partido':'Entrenamiento',sessionId=s=>s.id||s.date+':'+(s.kind||'training');
 let context=null,revision=0,returnPoint=null,report=null,teamsRevision=0;
 function monthsBetween(from,to){const months=[];let current=from.slice(0,7);while(current<=to.slice(0,7)&&months.length<12){months.push(current);const next=date(current+'-01');next.setUTCMonth(next.getUTCMonth()+1);current=iso(next).slice(0,7);}return months;}
 function copyReset(){report=null;$('playerAttendanceCopy').disabled=true;$('playerAttendanceCopyStatus').textContent='';$('playerAttendanceFallback').hidden=true;$('playerAttendanceCopyText').value='';}
 function status(text,error=false){$('playerAttendanceStatus').textContent=text;$('playerAttendanceStatus').dataset.error=String(error);}
 function clearContent(){copyReset();$('playerAttendanceStats').replaceChildren();$('playerAttendanceCalendars').replaceChildren();$('playerAttendanceDayNote').textContent='';}
 function restore(){revision++;context=null;clearContent();document.body.style.overflow=returnPoint?.overflow||'';const point=returnPoint;returnPoint=null;if(point?.opener?.isConnected){point.opener.focus({preventScroll:true});$('attendanceHistory').scrollLeft=point.left;window.scrollTo(point.x,point.y);if($('coachTeamDialog')&&point.teamScroll!=null)$('coachTeamDialog').scrollTop=point.teamScroll;}}
 dialog.addEventListener('close',restore);
 $('playerAttendanceClose').onclick=()=>dialog.close();
 window.addEventListener('coach:clear',()=>{revision++;if(returnPoint)document.body.style.overflow=returnPoint.overflow;returnPoint=null;context=null;clearContent();if(dialog.open)dialog.close();});
 function render(sessions,from,to){
  clearContent();const all=new Map();
  const filter=$('playerAttendanceKind').value;
  for(const session of sessions){if(!session.cancelled&&session.date>=from&&session.date<=to&&(filter==='all'||(session.kind||'training')===filter)){if(!Array.isArray(session.players))throw Error('Datos inválidos');all.set(sessionId(session),session);}}
  const entries=[...all.values()].sort((a,b)=>sessionId(a).localeCompare(sessionId(b))).flatMap(session=>{const player=session.players.find(p=>p.key===context.player.key);return player?[{date:session.date,kind:session.kind||'training',present:player.present===true,note:player.note||''}]:[];});
  const present=entries.filter(e=>e.present).length,total=entries.length,absent=total-present,byDate=new Map(),sessionDates=new Set([...all.values()].map(s=>s.date));for(const entry of entries){if(!byDate.has(entry.date))byDate.set(entry.date,[]);byDate.get(entry.date).push(entry);}
  $('playerAttendancePeriod').textContent='Del '+label(from)+' al '+label(to);
  for(const [title,value]of [['Sesiones',total],['Asistencias',present],['Faltas',absent],['Asistencia',total?Math.round(present*100/total)+' %':'—']]){const card=make('div');card.append(make('strong',String(value)),make('span',title));$('playerAttendanceStats').append(card);}
  for(const month of monthsBetween(from,to)){
   const card=make('section');card.className='player-attendance-month';card.append(make('h3',monthLabel(month)));
   const grid=make('div');grid.className='player-attendance-grid';grid.setAttribute('aria-label','Sesiones de '+monthLabel(month));
   for(const name of ['L','M','X','J','V','S','D']){const header=make('span',name);header.className='player-attendance-weekday';header.setAttribute('aria-hidden','true');grid.append(header);}
   const start=date(month+'-01'),offset=(start.getUTCDay()+6)%7,end=new Date(Date.UTC(start.getUTCFullYear(),start.getUTCMonth()+1,0,12)).getUTCDate();
   for(let i=0;i<offset;i++){const blank=make('span');blank.setAttribute('aria-hidden','true');grid.append(blank);}
   for(let number=1;number<=end;number++){
    const value=month+'-'+String(number).padStart(2,'0'),dayEntries=byDate.get(value),inside=value>=from&&value<=to,attended=dayEntries?.filter(e=>e.present).length||0;
    const state=!inside?'outside':dayEntries?(attended===dayEntries.length?'present':attended?'mixed':'absent'):sessionDates.has(value)?'unlisted':'none';
    const description=dayEntries&&inside?dayEntries.map(e=>kindLabel(e.kind)+': '+(e.present?'Asistió':'Faltó')).join(' · '):state==='unlisted'?'No figuraba en la lista':state==='outside'?'Fuera del periodo':'Sin sesión registrada';
    const cell=make(dayEntries&&inside?'button':'span');cell.className='player-attendance-day';cell.dataset.state=state;cell.dataset.date=value;cell.setAttribute('aria-label',fullLabel(value)+': '+description);cell.title=fullLabel(value)+': '+description;
    cell.append(make('span',String(number)));const symbol=make('small',dayEntries?.length>1?attended+'/'+dayEntries.length:state==='present'?'✓':state==='absent'?'×':state==='unlisted'?'—':'');symbol.setAttribute('aria-hidden','true');cell.append(symbol);
    if(dayEntries&&inside){cell.type='button';cell.onclick=()=>{$('playerAttendanceDayNote').textContent=fullLabel(value)+' · '+dayEntries.map(e=>kindLabel(e.kind)+': '+(e.present?'Asistió':'Faltó')+(e.note?' · '+e.note:'')).join(' · ');};}
    grid.append(cell);
   }
   card.append(grid);$('playerAttendanceCalendars').append(card);
  }
  report=['Asistencia · '+clean(context.team.name),'Del '+label(from)+' al '+label(to)+' · '+$('playerAttendanceKind').selectedOptions[0].textContent,'',`${clean(context.player.name)} ${present}/${total}`,'Asistencia: '+(total?Math.round(present*100/total)+' %':'sin sesiones registradas'),'',...entries.map(e=>fullLabel(e.date)+' · '+kindLabel(e.kind)+' · '+(e.present?'Asistió':'Faltó'))].join('\n');
  $('playerAttendanceCopy').disabled=!total;status(total?'Pulsa una sesión para consultar su detalle.':'No hay sesiones registradas para este jugador en el periodo elegido.');
 }
 async function query(){
  if(!context)return;const from=$('playerAttendanceFrom').value,to=$('playerAttendanceTo').value,token=++revision;clearContent();
  if(!from||!to||from>to||from<context.season+'-07-01'||to>(context.season+1)+'-06-30'){status('Elige dos fechas válidas de esta temporada, en orden.',true);$('playerAttendanceApply').disabled=false;return;}
  status('Consultando asistencia…');$('playerAttendanceApply').disabled=true;
  try{
   const months=monthsBetween(from,to),responses=[],team=context.team.key;
   for(let i=0;i<months.length;i+=3){const batch=await Promise.all(months.slice(i,i+3).map(month=>window.ClubAuth.authorized('/rest/v1/rpc/bm_pinto_coach_session_history_182',{p_team_key:team,p_month:month+'-01',p_kind:$('playerAttendanceKind').value,p_include_cancelled:false})));if(token!==revision||!context)return;responses.push(...batch);}
   if(responses.some(r=>!Array.isArray(r?.sessions)))throw Error('Datos inválidos');render(responses.flatMap(r=>r.sessions),from,to);
  }catch(error){if(token!==revision)return;if(error.status===401||error.status===403||error.code==='42501'){window.dispatchEvent(new Event('coach:access-denied'));return;}status('No se pudo consultar la asistencia. Vuelve a intentarlo.',true);}
  finally{if(token===revision)$('playerAttendanceApply').disabled=false;}
 }
 async function loadTeams(){
  const active=context,token=++teamsRevision;const select=$('playerAttendanceTeamSelect');select.replaceChildren();const original=make('option',active.team.name);original.value=active.team.key;select.append(original);$('playerAttendanceTeamField').hidden=true;$('playerAttendanceTeamsStatus').textContent='Consultando sus equipos…';
  try{const teams=await window.ClubAuth.authorized('/rest/v1/rpc/bm_pinto_coach_player_teams_183',{p_player_key:active.player.key});if(context!==active||token!==teamsRevision)return;if(!Array.isArray(teams))throw Error('Datos inválidos');const unique=new Map([[active.team.key,{key:active.team.key,name:active.team.name,player_key:active.player.key}],...teams.map(t=>[t.key,t])]);select.replaceChildren();for(const t of unique.values()){const option=make('option',t.name);option.value=t.key;option.dataset.playerKey=t.player_key;select.append(option);}select.value=active.team.key;$('playerAttendanceTeamField').hidden=unique.size<2;$('playerAttendanceTeamsStatus').textContent=unique.size>1?'Pertenece a varios equipos. Las sesiones y los porcentajes se consultan por separado.':'';}
  catch(error){if(context!==active||token!==teamsRevision)return;if(error.status===401||error.status===403||error.code==='42501'){window.dispatchEvent(new Event('coach:access-denied'));return;}$('playerAttendanceTeamsStatus').textContent='No se pudieron consultar sus otros equipos. Puedes volver a abrir este calendario para reintentar.';}
 }
 $('playerAttendanceTeamSelect').onchange=()=>{if(!context)return;const option=$('playerAttendanceTeamSelect').selectedOptions[0];context={...context,team:{key:option.value,name:option.textContent},player:{...context.player,key:option.dataset.playerKey||context.player.key}};$('playerAttendanceTeam').textContent=context.team.name+' · '+context.season+'/'+(context.season+1);query();};
 window.addEventListener('coach:player-attendance',event=>{
  const detail=event.detail;if(!detail?.player?.key||!detail.team?.key||!Number.isInteger(detail.season))return;
  if(dialog.open)return;revision++;context=detail;returnPoint={opener:detail.opener,x:window.scrollX,y:window.scrollY,left:$('attendanceHistory').scrollLeft,overflow:document.body.style.overflow,teamScroll:$('coachTeamDialog')?.scrollTop};
  $('playerAttendanceTitle').textContent=detail.player.name;$('playerAttendanceTeam').textContent=detail.team.name+' · '+detail.season+'/'+(detail.season+1);
  for(const id of ['playerAttendanceFrom','playerAttendanceTo']){$(id).min=detail.season+'-07-01';$(id).max=(detail.season+1)+'-06-30';}
  $('playerAttendanceFrom').value=detail.from;$('playerAttendanceTo').value=detail.to;$('playerAttendanceKind').value=detail.kind||'all';$('playerAttendanceApply').disabled=false;
  clearContent();dialog.showModal();document.body.style.overflow='hidden';render(detail.sessions,detail.from,detail.to);dialog.scrollTop=0;loadTeams();
 });
 $('playerAttendanceApply').onclick=query;
 $('playerAttendanceKind').onchange=query;
 $('playerAttendanceSeason').onclick=()=>{if(!context)return;$('playerAttendanceFrom').value=context.season+'-07-01';$('playerAttendanceTo').value=(context.season+1)+'-06-30';query();};
 for(const id of ['playerAttendanceFrom','playerAttendanceTo'])$(id).oninput=()=>{revision++;copyReset();$('playerAttendanceApply').disabled=false;status('Pulsa Consultar para aplicar las fechas.');};
 $('playerAttendanceCopy').onclick=async()=>{if(!report)return;const value=report,token=revision;try{await navigator.clipboard.writeText(value);if(token===revision)$('playerAttendanceCopyStatus').textContent='Detalle copiado. Ya puedes pegarlo en WhatsApp.';}catch{if(token!==revision)return;$('playerAttendanceCopyStatus').textContent='Selecciona y copia el detalle de abajo.';$('playerAttendanceCopyText').value=value;$('playerAttendanceFallback').hidden=false;$('playerAttendanceCopyText').focus();$('playerAttendanceCopyText').select();}};
})();
