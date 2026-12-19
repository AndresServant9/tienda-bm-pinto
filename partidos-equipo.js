(() => {
 'use strict';
 const node=(tag,text,className)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(className)n.className=className;return n;};
 const official='https://resultadosbalonmano.isquad.es/maqueta/';
 const cached=new Map(),pendingCalendars=new Map(),dateFormat=new Intl.DateTimeFormat('es-ES',{weekday:'long',day:'numeric',month:'long'});
 const madridDay=()=>{const p=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());return ['year','month','day'].map(k=>p.find(x=>x.type===k).value).join('-');};
 async function calendar(team){
  const old=cached.get(team);if(old&&Date.now()-old.at<(old.data.stale?60000:900000))return old.data;
  if(pendingCalendars.has(team))return pendingCalendars.get(team);
  const task=(async()=>{
   const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),12000);
   try{
    const response=await fetch('/api/partidos?equipo='+encodeURIComponent(team)+'&v=220',{signal:controller.signal});if(!response.ok)throw Error('No disponible');
    let data=await response.json();if(data.team!==Number(team)||data.season!=='2026/2027'||!Array.isArray(data.events)||data.events.length>500)throw Error('Respuesta inválida');
    if(window.ClubPublicCalendar){const stale=data.stale===true;data=window.ClubPublicCalendar.remember(team,data);if(stale)data={...data,stale:true};}
    cached.set(team,{data,at:Date.now()});return data;
   }catch(error){
    const saved=window.ClubPublicCalendar?.read(team);if(!saved)throw error;const data={...saved,stale:true};cached.set(team,{data,at:Date.now()});return data;
   }finally{clearTimeout(timeout);}
  })();
  pendingCalendars.set(team,task);try{return await task;}finally{if(pendingCalendars.get(team)===task)pendingCalendars.delete(team);}
 }

 function schedule(box,data,team,context={}){
  box.replaceChildren();const today=madridDay(),ordered=[...data.events].sort((a,b)=>(a.date+(a.time||'99:99')).localeCompare(b.date+(b.time||'99:99'))),upcoming=ordered.filter(e=>e.status==='pending'&&e.date>=today),postponed=ordered.filter(e=>e.status==='postponed'&&e.date>=today),cancelled=ordered.filter(e=>e.status==='cancelled'&&e.date>=today),next=upcoming[0];
  const stamp=new Date(data.checked_at);if(Number.isFinite(stamp.getTime()))box.append(node('p',(data.stale?'Última actualización correcta: ':'Actualizado ')+new Intl.DateTimeFormat('es-ES',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Madrid'}).format(stamp),'match-updated'));
  if(data.stale){const warning=node('p','Pendiente de actualizar. Federación no responde; se muestra el último calendario guardado. La fecha y la hora podrían haber cambiado.','match-notice match-stale');warning.setAttribute('role','status');box.append(warning);}
  function fixture(e,featured=false){
   const card=node('article',null,'match-fixture'+(featured?' match-next':'')+' match-status-'+e.status);
   const heading=node('div',null,'match-fixture-heading');
   if(featured)heading.append(node('p',e.status==='cancelled'?'PARTIDO CANCELADO':e.status==='postponed'?'PARTIDO APLAZADO':'PRÓXIMO PARTIDO','match-eyebrow'));
   const competition=[e.league,e.phase,e.group||e.competition,e.round].filter(Boolean).join(' · ');
   if(competition)heading.append(node('p',competition,'match-competition'));
   card.append(heading);
   const date=new Date(e.date+'T12:00:00'),when=node('div',null,'match-when'),day=node('time',null,'match-date');
   day.dateTime=e.date;day.setAttribute('aria-label',dateFormat.format(date));
   const tile=node('span',null,'match-date-tile');tile.setAttribute('aria-hidden','true');
   tile.append(node('strong',new Intl.DateTimeFormat('es-ES',{day:'numeric'}).format(date)),node('span',new Intl.DateTimeFormat('es-ES',{month:'short'}).format(date).replace('.','')));
   const dateCopy=node('span',null,'match-date-copy');
   dateCopy.append(node('strong',new Intl.DateTimeFormat('es-ES',{weekday:'long'}).format(date)),node('span',new Intl.DateTimeFormat('es-ES',{day:'numeric',month:'long'}).format(date)));
   day.append(tile,dateCopy);
   const clock=node('div',null,'match-clock'+(e.time?'':' match-clock-pending'));
   clock.append(node('span','Hora del partido'),node('strong',e.time||'Por confirmar'));when.append(day,clock);card.append(when);
   const versus=node('div',null,'match-versus'),home=node('div',null,'match-team match-home'),away=node('div',null,'match-team match-away');
   home.append(node('span','Local','match-team-label'),node('strong',e.home));away.append(node('span','Visitante','match-team-label'),node('strong',e.away));
   const separator=node('span','vs','match-versus-label');separator.setAttribute('aria-label','contra');versus.append(home,separator,away);card.append(versus);
   if(e.status==='postponed')card.append(node('p','Aplazado · Comprueba la nueva fecha','match-notice'));
   if(window.ClubMatchPlans)window.ClubMatchPlans.attach(card,{event:e,team,canEdit:context.canEdit,onChange:context.onChange});
   else card.append(node('p','Sede: por confirmar','match-venue'),node('p','Convocatoria: por confirmar','match-meeting'));
   if(context.canEdit&&e.status!=='cancelled'&&e.status!=='postponed')window.BMStats?.attach(card,e,team);
   if(featured&&context.canEdit&&e.status==='pending'&&window.ClubMatchWhatsApp)window.ClubMatchWhatsApp.attach(card,{event:{...e,_calendar_stale:data.stale===true},team,group:context.group,season:context.season});
   if(e.status==='finished')card.append(node('p','Finalizado · Resultado en Federación','match-help'));
   const source=link('Ver detalles oficiales ↗',e.official_url||official+'#v=ver&p=club&club=295&t=21&s=1&se=0&temp=2627');
   if(source){const footer=node('div',null,'match-fixture-footer');source.classList.add('match-official-link');footer.append(source);card.append(footer);}return card;
  }
  for(const e of cancelled)box.append(fixture(e,true));
  if(postponed.length)box.append(fixture(postponed[0],true));
  if(next)box.append(fixture(next,true));else box.append(node('p','Pendiente de publicación: no hay próximos partidos con fecha para este equipo.','match-notice'));
  if(data.phases?.length){const phases=node('div',null,'match-phase-status');phases.append(node('h4','Fases de la competición'));for(const phase of data.phases){const row=node('p',null,phase.published?'match-phase-published':'match-phase-pending');row.append(node('strong',phase.name+' · '),node('span',phase.published?phase.groups.join(', '):'Pendiente de publicación para este equipo'));phases.append(row);}phases.append(node('p','Se mostrarán los partidos de la siguiente fase cuando Federación los publique para este equipo.','match-help'));box.append(phases);}
  function phaseList(label,events){if(!events.length)return;const details=node('details',null,'match-following'),summary=node('summary');summary.append(node('span',label),node('span',String(events.length),'match-count'));details.append(summary);const groups=new Map();for(const e of events){const key=[e.league,e.phase||'Fase no informada',e.group||e.competition].filter(Boolean).join(' · ');if(!groups.has(key))groups.set(key,[]);groups.get(key).push(e);}for(const [title,entries]of groups){details.append(node('h4',title));for(const e of entries)details.append(fixture(e));}box.append(details);}
  phaseList('Próximos encuentros',upcoming.slice(1));
  if(postponed.length>1){const details=node('details',null,'match-following');details.append(node('summary','Partidos aplazados ('+postponed.length+')'));for(const e of postponed.slice(1))details.append(fixture(e));box.append(details);}
  const actions=node('div',null,'match-calendar-actions'),agenda='/api/partidos?equipo='+Number(team.id)+'&formato=ics',download=node('a','Descargar calendario de Federación','match-link match-secondary');download.href=agenda;download.download='partidos-pinto.ics';actions.append(download);
  if(location.protocol==='https:'){const subscribe=node('a','Añadir a Google Calendar ↗','match-link match-secondary');subscribe.href='https://www.google.com/calendar/render?cid='+encodeURIComponent(location.origin+agenda);subscribe.target='_blank';subscribe.rel='noopener noreferrer';actions.append(subscribe);}
  box.append(actions,node('p','El calendario de Federación no incluye la convocatoria ni los ajustes del entrenador. Consulta aquí la información confirmada del equipo.','match-help match-calendar-help'));
 }
 function link(label,url){try{const u=new URL(url);if(u.origin!==new URL(official).origin||u.pathname!=='/maqueta/')return null;const a=node('a',label,'match-link');a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';return a;}catch{return null;}}
 function render(box,data,options={}){
  const heading=node('div',null,'match-section-heading');heading.append(node('h2','Partidos'),node('span',data.season,'match-season'));box.replaceChildren(heading);
  box.append(node('p','Consulta los próximos partidos de tus equipos. La convocatoria la confirma tu entrenador.','match-help match-intro'));
  if(!data.groups?.length){box.append(node('p','Todavía no hay un equipo vinculado a esta ficha.'));return;}
  const groups=node('div',null,'match-groups');box.append(groups);
  for(const group of data.groups){
   const section=node('section',null,'match-group');section.append(node('h3',group.name));if(group.extra)section.append(node('p','Equipo habitual · Desde '+new Intl.DateTimeFormat('es-ES').format(new Date(group.start_date+'T12:00:00')),'match-help'));
   const tabs=node('div',null,'match-tabs'),content=node('div',null,'match-team-content');tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Equipos de '+group.name);section.append(tabs,content);groups.append(section);
   if(!group.teams?.length){content.append(node('p','Calendario pendiente de vincular.'));const a=link('Ver equipos del club en la Federación',official+'#v=ver&p=club&club=295&t=21&s=1&se=0');if(a)content.append(a);continue;}
   let revision=0;
   const select=async team=>{const version=++revision;for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.id===String(team.id)));content.replaceChildren(node('h4',team.name,'match-team-title'));const target=node('div');target.setAttribute('aria-live','polite');content.append(target);const a=link('Ver todos los equipos del club en Federación ↗',official+'#v=ver&p=club&club=295&t=21&s=1&se=0&temp=2627');if(a){a.classList.add('match-club-link');content.append(a);}target.append(node('p','Consultando próximos partidos…'));try{if(data.season!=='2026/2027'||!link('',team.url))throw Error('Sin calendario');const raw=await calendar(team.id),feed=window.ClubMatchPlans?await window.ClubMatchPlans.prepare(raw,team):raw;if(version!==revision||!target.isConnected)return;schedule(target,feed,team,{canEdit:options.coach===true,group,season:data.season,onChange:()=>select(team)});}catch{if(version!==revision||!target.isConnected)return;const warning=node('p','Pendiente de actualizar. No se pudo consultar la Federación y todavía no hay un calendario guardado para este equipo. Puedes abrir el calendario oficial.','match-notice match-stale');warning.setAttribute('role','status');target.replaceChildren(warning);}};
   for(const team of group.teams){const b=node('button',['A','B','Rojo','Azul'].includes(team.variant)?'Equipo '+team.variant:team.variant||'Equipo');b.type='button';b.dataset.id=team.id;b.onclick=()=>select(team);tabs.append(b);}select(group.teams[0]);
  }
 }
 function controller(box,rpcName){let epoch=0;return {clear(){epoch++;box.replaceChildren();box.hidden=true;},async load(body){const token=++epoch;box.hidden=false;box.replaceChildren(node('p','Consultando calendarios…'));try{const data=await window.ClubAuth.authorized('/rest/v1/rpc/'+rpcName,body);if(token!==epoch)return;render(box,data,{coach:rpcName==='bm_pinto_coach_matches_185'});}catch(error){if(token!==epoch)return;box.replaceChildren(node('p','No se pudieron consultar los calendarios.'));if(error.status===401||error.status===403){box.hidden=true;window.dispatchEvent(new Event('coach:access-denied'));return;}const retry=node('button','Reintentar');retry.type='button';retry.onclick=()=>this.load(body);box.append(retry);}}};}
 window.ClubMatches={render,controller};
 const coach=document.getElementById('coachMatchesSection');if(coach){const c=controller(coach,'bm_pinto_coach_matches_185');window.addEventListener('coach:clear',()=>c.clear());window.addEventListener('coach:select-team',e=>{if(e.defaultPrevented)return;c.clear();if(e.detail.mode==='matches')void c.load({p_team_key:e.detail.team.key});});}
 const player=document.getElementById('playerMatches');if(player){const c=controller(player,'bm_pinto_player_matches_185');window.addEventListener('player:clear',()=>c.clear());window.addEventListener('player:loaded',e=>void c.load({p_player_id:e.detail.id}));}
})();
