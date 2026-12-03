(() => {
 'use strict';
 const auth=window.ClubAuth,get=id=>document.getElementById(id),node=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n;};
 const rpc=(name,body={})=>auth.authorized('/rest/v1/rpc/'+name,body);
 let generation=0,rosterRevision=0,allowed=false,teams=[],selected=null,offset=0,total=0,rosterBusy=false;
 const pageSize=50,normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const savingFavorites=new Set();
 function accessMessage(text,error=false){get('coachAccess').textContent=text;get('coachAccess').dataset.error=String(error);}
 function clear(){allowed=false;teams=[];selected=null;offset=0;total=0;rosterBusy=false;rosterRevision++;savingFavorites.clear();get('coachContent').hidden=true;get('coachRosterSection').hidden=true;get('coachRoster').replaceChildren();get('coachTeams').replaceChildren();get('coachSeason').textContent='';get('coachTeamSearch').value='';get('coachTeamStatus').textContent='';}
 function denied(error){if(error.status===401||error.status===403){generation++;clear();accessMessage('Tu cuenta ya no tiene acceso al área de entrenadores.',true);return true;}return false;}
 function renderTeams(){
  const query=normalize(get('coachTeamSearch').value),visible=teams.filter(t=>normalize(t.name).includes(query)).sort((a,b)=>Number(b.favorite)-Number(a.favorite));
  get('coachTeams').replaceChildren();
  for(const team of visible){const card=node('article','');card.className='coach-team';card.setAttribute('aria-current',String(selected?.key===team.key));
   card.append(node('h3',team.name),node('p',team.players+' jugadores/as'));
   const actions=node('div','');actions.className='coach-team-actions';const open=node('button','Ver plantilla');open.type='button';open.onclick=()=>{selected=team;offset=0;renderTeams();loadRoster(true);};
   const favorite=node('button',team.favorite?'★ Favorito':'☆ Favorito');favorite.type='button';favorite.className='coach-favorite';favorite.setAttribute('aria-pressed',String(team.favorite));favorite.setAttribute('aria-label',(team.favorite?'Quitar de favoritos: ':'Añadir a favoritos: ')+team.name);
   favorite.disabled=savingFavorites.has(team.key);
   favorite.onclick=async()=>{if(!allowed||savingFavorites.has(team.key))return;const version=generation,desired=!team.favorite;favorite.disabled=true;savingFavorites.add(team.key);
    try{await rpc('bm_pinto_coach_set_favorite',{p_team_key:team.key,p_favorite:desired});if(version!==generation)return;team.favorite=desired;get('coachTeamStatus').textContent=team.favorite?'Equipo añadido a tus favoritos.':'Equipo retirado de tus favoritos.';}
    catch(error){if(version===generation&&!denied(error)){favorite.disabled=false;get('coachTeamStatus').textContent='No se pudo guardar el favorito. Inténtalo de nuevo.';}}
    finally{if(version===generation){savingFavorites.delete(team.key);const message=get('coachTeamStatus').textContent;renderTeams();get('coachTeamStatus').textContent=message;}}
   };
   actions.append(open,favorite);card.append(actions);get('coachTeams').append(card);
  }
  get('coachTeamStatus').textContent=visible.length?'':teams.length?'No hay equipos que coincidan con la búsqueda.':'Todavía no hay plantillas de esta campaña disponibles.';
 }
 async function loadTeams(){
  const version=generation;get('coachRefresh').disabled=true;get('coachTeamStatus').textContent='Consultando equipos…';
  try{const data=await rpc('bm_pinto_coach_teams');if(version!==generation)return;if(!Array.isArray(data?.teams))throw Error('Respuesta inválida');teams=data.teams;get('coachSeason').textContent='Temporada '+data.season;renderTeams();}
  catch(error){if(version===generation&&!denied(error)){get('coachTeams').replaceChildren();get('coachTeamStatus').textContent='No se pudieron consultar los equipos. Pulsa Actualizar para reintentarlo.';}}
  finally{if(version===generation)get('coachRefresh').disabled=false;}
 }
 function pager(){get('coachRosterPrevious').disabled=rosterBusy||offset===0;get('coachRosterNext').disabled=rosterBusy||offset+pageSize>=total;}
 async function loadRoster(focus=false){
  if(!allowed||!selected)return;const version=generation,revision=++rosterRevision,key=selected.key;rosterBusy=true;pager();get('coachRosterSection').hidden=false;get('coachRosterTitle').textContent=selected.name;get('coachRoster').replaceChildren();get('coachRosterCount').textContent='';get('coachRosterStatus').textContent='Consultando plantilla…';
  if(focus){get('coachRosterSection').scrollIntoView({block:'start',behavior:'smooth'});get('coachRosterSection').focus({preventScroll:true});}
  try{const data=await rpc('bm_pinto_coach_roster',{p_team_key:key,p_offset:offset,p_limit:pageSize});if(version!==generation||revision!==rosterRevision)return;if(!Array.isArray(data?.players)||!Number.isInteger(data.total))throw Error('Respuesta inválida');total=data.total;
   for(const p of data.players){const row=document.createElement('tr');row.append(node('td',p.name),node('td',p.dorsal_status==='assigned'?String(p.dorsal):p.dorsal_status==='review'?'Por revisar':'Pendiente de asignar'));get('coachRoster').append(row);}
   get('coachRosterStatus').textContent=data.players.length?'':'No hay jugadores en esta plantilla.';get('coachRosterCount').textContent=total?`${offset+1}–${Math.min(offset+pageSize,total)} de ${total}`:'0 jugadores';
  }catch(error){if(version===generation&&revision===rosterRevision&&!denied(error)){total=0;get('coachRosterStatus').textContent='No se pudo consultar la plantilla. Vuelve a seleccionar el equipo.';}}
  finally{if(version===generation&&revision===rosterRevision){rosterBusy=false;pager();}}
 }
 async function checkAccess(session){
  const version=++generation;clear();get('coachLogin').hidden=Boolean(session);if(!session){accessMessage('Inicia sesión con tu cuenta del club.');return;}
  accessMessage('Comprobando acceso…');
  try{const [admin,roles]=await Promise.all([auth.isAdmin(),rpc('bm_pinto_my_club_roles')]);if(version!==generation)return;
   if(!admin&&roles?.coach!==true){accessMessage('Tu cuenta no tiene el rol de entrenador. Contacta con el club si necesitas este acceso.',true);return;}
   allowed=true;get('coachContent').hidden=false;accessMessage('');await loadTeams();
  }catch(error){if(version===generation)accessMessage('No se pudo comprobar el acceso. Vuelve a abrir esta sección.',true);}
 }
 get('coachLogin').onclick=()=>window.ClubAccount.open();get('coachRefresh').onclick=()=>checkAccess(auth.current());get('coachTeamSearch').oninput=renderTeams;
 get('coachRosterPrevious').onclick=()=>{if(rosterBusy)return;offset=Math.max(0,offset-pageSize);loadRoster();};get('coachRosterNext').onclick=()=>{if(rosterBusy)return;offset+=pageSize;loadRoster();};
 auth.subscribe(checkAccess);auth.getSession().then(checkAccess).catch(()=>accessMessage('No se pudo comprobar la sesión.',true));
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')checkAccess(auth.current());});
})();
