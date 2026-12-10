(() => {
 'use strict';
 const MAX_PLAYERS=16,drafts=new Map(),rosters=new Map();
 let generation=0,account=window.ClubAuth?.current()?.user?.id||null;
 const node=(tag,text,cls)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el;};
 const line=value=>String(value||'').replace(/[\r\n\t]+/g,' ').trim();
 const time=value=>typeof value==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d/.test(value)?value.slice(0,5):null;
 const normalized=value=>line(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const owner=()=>window.ClubAuth?.current()?.user?.id||null;
 const shortTeam=value=>line(value).replace(/^grupo egido bm pinto\b/i,'BM Pinto').replace(/^club balonmano\b/i,'BM').replace(/\bBM\.?\s+Pinto\b/i,'BM Pinto');
 function message(event,team,draft={}){
  const plan=event._confirmed?event._plan:null,venue=plan?.venue,meeting=event.status==='pending'&&plan?.meeting_at?.slice(0,10)===event.date?time(plan.meeting_at.slice(11)):null,kickoff=time(event.time);
  const round=/^J\s*(\d+)$/i.exec(line(event.round)),competition=normalized(event.league||event.competition);
  const heading=round?Number(round[1])+'ª JORNADA'+(competition.includes('liga')?' DE LIGA':''):line(event.round)||'PRÓXIMO PARTIDO';
  const date=new Date(event.date+'T12:00:00Z'),weekday=new Intl.DateTimeFormat('es-ES',{weekday:'long',timeZone:'Europe/Madrid'}).format(date);
  const dateText=new Intl.DateTimeFormat('es-ES',{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'Europe/Madrid'}).format(date);
  const parts=[draft.notice?.trim()||'Buenas tardes.','*'+heading+'*'];
  if(event.phase)parts.push(line(event.phase));
  parts.push('*'+shortTeam(event.home)+' 🆚 '+shortTeam(event.away)+'*','📆 '+weekday[0].toUpperCase()+weekday.slice(1)+' '+dateText,
   '🕘 '+(meeting?meeting+' h':'Convocatoria por confirmar')+' (partido '+(kickoff?kickoff+' h':'por confirmar')+')');
  if(meeting&&plan.meeting_place)parts.push('Punto de encuentro: '+line(plan.meeting_place));
  if(venue){
   parts.push('📍 '+line(venue.name)+(venue.town?' · '+line(venue.town):''));
   parts.push('https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent([venue.name,venue.address,venue.town].filter(Boolean).map(line).join(', ')));
  }else parts.push('📍 Sede por confirmar');
  if(!event._confirmed||!venue||!meeting||!kickoff)parts.push('⚠️ Información pendiente de confirmar por el entrenador.');
  if(event._calendar_stale)parts.push('⚠️ Calendario pendiente de actualizar. La fecha y la hora podrían haber cambiado.');
  if(draft.includePlayers){
   const names=(draft.names||[]).map(line).filter(Boolean);
   if(names.length>MAX_PLAYERS)throw new RangeError('Máximo 16 convocados.');
   const variant=['A','B','Rojo','Azul'].includes(team.variant)?'EQUIPO '+team.variant.toLocaleUpperCase('es'):'CONVOCADOS';
   parts.push('*JUGADORES/AS '+variant+'*\n'+names.map((name,index)=>(index+1)+'. '+name).join('\n'));
  }else parts.push('Lista de convocados: por confirmar.');
  return parts.join('\n\n');
 }
 function reset(){generation++;drafts.clear();rosters.clear();for(const box of document.querySelectorAll('.match-whatsapp'))box.remove();}
 window.ClubAuth?.subscribe?.(session=>{const next=session?.user?.id||null;if(next!==account){account=next;reset();}});
 window.addEventListener('coach:clear',reset);
 window.addEventListener('coach:roster-changed',()=>{rosters.clear();});
 async function roster(teamKey,actor){
  const key=actor+'|'+teamKey,old=rosters.get(key);
  if(old&&Date.now()-old.at<60000)return old.promise;
  const promise=(async()=>{const players=[];let total=0;
   do{
    const data=await window.ClubAuth.authorized('/rest/v1/rpc/bm_pinto_coach_roster_182',{p_team_key:teamKey,p_offset:players.length,p_limit:100});
    if(!Array.isArray(data?.players)||!Number.isInteger(data.total)||data.total<0||data.total>1000)throw Error('Plantilla no disponible');
    total=data.total;if(!data.players.length&&players.length<total)throw Error('Plantilla incompleta');
    for(const player of data.players){if(typeof player.key!=='string'||typeof player.name!=='string')throw Error('Plantilla no disponible');players.push(player);}
   }while(players.length<total);
   if(new Set(players.map(p=>p.key)).size!==players.length)throw Error('Plantilla duplicada');
   return players;
  })();rosters.set(key,{at:Date.now(),promise});
  try{return await promise;}catch(error){if(rosters.get(key)?.promise===promise)rosters.delete(key);throw error;}
 }
 function attach(card,{event,team,group,season}){
  const actor=owner();if(!actor||!group?.key||event.status!=='pending')return;
  const epoch=generation,key=[actor,season,group.key,team.id,event._source?.id||event.id].join('|');
  const state=drafts.get(key)||{notice:'Buenas tardes.',includePlayers:false,selected:new Set(),aliases:new Map()};
  drafts.set(key,state);
  let players=null,loading=false,loaded=false;
  const active=()=>epoch===generation&&owner()===actor&&card.isConnected;
  const box=node('section',undefined,'match-whatsapp'),heading=node('h4','Mensaje para WhatsApp'),actions=node('div',undefined,'match-whatsapp-actions');
  const copy=node('button','Copiar para WhatsApp','match-whatsapp-copy');copy.type='button';
  const details=node('details',undefined,'match-whatsapp-editor'),summary=node('summary','Preparar mensaje y convocados'),status=node('p','', 'match-whatsapp-status');status.setAttribute('role','status');
  actions.append(copy);details.append(summary);box.append(heading,actions,details,status);card.append(box);
  const noticeLabel=node('label','Saludo y avisos (opcional)'),notice=node('textarea');notice.rows=3;notice.maxLength=1000;notice.value=state.notice;notice.placeholder='Por ejemplo: este fin de semana el equipo Rojo no tiene jornada de liga.';noticeLabel.append(notice);
  const info=node('p','La hora y la sede se toman de la información confirmada del partido.','match-help'),edit=node('button','Cambiar convocatoria o sede','match-secondary');edit.type='button';
  edit.onclick=()=>{const editor=card.querySelector('.match-editor');if(editor){editor.open=true;editor.scrollIntoView({block:'start',behavior:'smooth'});editor.querySelector('summary')?.focus();}};
  const includeLabel=node('label',undefined,'match-callup-include'),include=node('input');include.type='checkbox';include.checked=state.includePlayers;includeLabel.append(include,node('span','Incluir lista de jugadores convocados'));
  const selection=node('div',undefined,'match-callup-selection'),selectionHelp=node('p','Selecciona hasta 16 jugadores para este mensaje. La lista no se publica en las fichas ni cambia la asistencia.','match-help'),rosterStatus=node('p','', 'match-help'),retry=node('button','Reintentar carga','match-secondary');
  retry.type='button';retry.hidden=true;rosterStatus.setAttribute('role','status');
  const bulk=node('div',undefined,'match-callup-bulk'),all=node('button','Seleccionar todos','match-secondary'),none=node('button','Quitar selección','match-secondary'),count=node('p','', 'match-callup-count'),list=node('div',undefined,'match-callup-list');
  all.type=none.type='button';bulk.append(all,none);selection.append(selectionHelp,rosterStatus,retry,bulk,count,list);
  const previewLabel=node('label','Vista previa del mensaje'),preview=node('textarea');preview.rows=12;preview.readOnly=true;preview.className='match-whatsapp-preview';previewLabel.append(preview);
  const copyPreview=node('button','Copiar mensaje','match-whatsapp-copy-preview');copyPreview.type='button';
  const privacy=node('p','Los nombres solo se incluyen al preparar el mensaje y copiarlo. Este borrador se conserva mientras sigues en los partidos de este equipo.','match-help');
  details.append(noticeLabel,info,edit,includeLabel,selection,previewLabel,copyPreview,privacy);
  function names(){return (players||[]).filter(p=>state.selected.has(p.key)).map(p=>state.aliases.get(p.key)||p.name);}
  function refresh(){
   selection.hidden=!state.includePlayers;
   count.textContent=state.selected.size+' / '+MAX_PLAYERS+' convocados';
   all.textContent=players?.length>MAX_PLAYERS?'Seleccionar primeros 16':'Seleccionar todos';
   all.disabled=none.disabled=loading||!loaded;
   preview.value=message(event,team,{notice:state.notice,includePlayers:state.includePlayers,names:names()});
  }
  function renderPlayers(){
   list.replaceChildren();
   for(const player of players){
    const row=node('div',undefined,'match-callup-player'),label=node('label',undefined,'match-callup-choice'),check=node('input');check.type='checkbox';check.checked=state.selected.has(player.key);
    const name=node('span',player.name);label.append(check,name);row.append(label);
    if(player.extra)row.append(node('small','Habitual de '+player.origin_team,'match-callup-origin'));
    const aliasBox=node('details',undefined,'match-callup-alias'),aliasLabel=node('label','Nombre para el mensaje (opcional)'),alias=node('input');alias.type='text';alias.maxLength=120;alias.placeholder=player.name;alias.value=state.aliases.get(player.key)||'';aliasLabel.append(alias);aliasBox.append(node('summary','Cambiar nombre en el mensaje'),aliasLabel);aliasBox.hidden=!check.checked;row.append(aliasBox);
    row.dataset.selected=String(check.checked);
    check.onchange=()=>{if(check.checked&&!state.selected.has(player.key)&&state.selected.size>=MAX_PLAYERS){check.checked=false;status.textContent='Máximo 16 convocados. Desmarca a un jugador para elegir otro.';return;}check.checked?state.selected.add(player.key):state.selected.delete(player.key);aliasBox.hidden=!check.checked;row.dataset.selected=String(check.checked);status.textContent='';refresh();};
    alias.oninput=()=>{state.aliases.set(player.key,line(alias.value));status.textContent='';refresh();};
    list.append(row);
   }
  }
  async function loadPlayers(){
   if(loading||loaded)return;loading=true;retry.hidden=true;rosterStatus.textContent='Consultando plantilla…';refresh();
   try{
    const rows=await roster(group.key,actor);if(!active())return;
    players=rows.filter(p=>!p.start_date||p.start_date<=event.date);loaded=true;
    const eligible=new Set(players.map(p=>p.key));for(const selected of state.selected)if(!eligible.has(selected))state.selected.delete(selected);
    for(const selected of [...state.selected].slice(MAX_PLAYERS))state.selected.delete(selected);
    rosterStatus.textContent=players.length?'Incluye los jugadores habituales incorporados antes de este partido.':'No hay jugadores disponibles para esta fecha.';
    renderPlayers();
   }catch(error){if(!active())return;rosterStatus.textContent='No se pudo consultar la plantilla. Vuelve a intentarlo para preparar la lista.';retry.hidden=false;
    if(error.status===401||error.status===403||error.code==='42501'){reset();window.dispatchEvent(new Event('coach:access-denied'));}
   }finally{if(active()){loading=false;refresh();}}
  }
  notice.oninput=()=>{state.notice=notice.value;status.textContent='';refresh();};
  include.onchange=()=>{state.includePlayers=include.checked;status.textContent='';refresh();if(include.checked)void loadPlayers();};
  details.addEventListener('toggle',()=>{if(details.open&&state.includePlayers)void loadPlayers();});
  retry.onclick=loadPlayers;
  all.onclick=()=>{state.selected.clear();for(const p of (players||[]).slice(0,MAX_PLAYERS))state.selected.add(p.key);status.textContent='';renderPlayers();refresh();};
  none.onclick=()=>{state.selected.clear();renderPlayers();refresh();};
  copy.onclick=copyPreview.onclick=async()=>{
   if(!active())return;
   if(state.includePlayers&&(!loaded||loading)){details.open=true;status.textContent='Espera a que se cargue la plantilla para copiar la lista.';void loadPlayers();return;}
   if(state.includePlayers&&!state.selected.size){details.open=true;status.textContent='Selecciona al menos un jugador o desmarca la opción de incluir la lista.';return;}
   if(state.includePlayers&&state.selected.size>MAX_PLAYERS){details.open=true;status.textContent='Máximo 16 convocados. Revisa la selección antes de copiar.';return;}
   const text=message(event,team,{notice:state.notice,includePlayers:state.includePlayers,names:names()});copy.disabled=copyPreview.disabled=true;
   try{await navigator.clipboard.writeText(text);if(active())status.textContent='Mensaje copiado. Ya puedes pegarlo en WhatsApp.';}
   catch{if(active()){details.open=true;preview.value=text;preview.focus();preview.select();status.textContent='No se pudo copiar automáticamente. Selecciona y copia el texto de la vista previa.';}}
   finally{if(active())copy.disabled=copyPreview.disabled=false;}
  };
  refresh();
 }
 window.ClubMatchWhatsApp={attach,message};
})();
