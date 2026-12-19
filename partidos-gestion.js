(() => {
 'use strict';
 const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;},rpc=(name,args={})=>window.ClubAuth.authorized('/rest/v1/rpc/'+name,args),dirty=new Set();let saving=0;
 const cut=t=>t?String(t).slice(0,5):null;
 const preferences=new WeakMap();
 function leadFor(team){
  if(!preferences.has(team)){
   const state={minutes:60,editors:new Set()};
   state.ready=rpc('bm_pinto_coach_meeting_lead_220',{p_team:Number(team.id)})
    .then(minutes=>{if(!Number.isInteger(minutes))throw Error();state.minutes=minutes;})
    .catch(()=>{state.unavailable=true;});
   preferences.set(team,state);
  }
  return preferences.get(team);
 }
 function suggestedMeeting(value,minutes){
  if(!value)return '';
  const [h,m]=value.split(':').map(Number),total=h*60+m-minutes;
  return total<0?'':String(Math.floor(total/60)).padStart(2,'0')+':'+String(total%60).padStart(2,'0');
 }
 function preferencePanel(team,pref,update){
  const panel=node('div',null,'match-preference'),label=node('label','Mi antelación para este equipo (minutos)'),
   input=node('input'),button=node('button','Guardar preferencia','match-secondary'),notice=node('p',null,'match-help');
  input.type='number';input.min='0';input.max='1439';input.required=true;input.value=String(pref.minutes);
  button.type='button';notice.setAttribute('role','status');
  label.append(input);panel.append(label,button,notice);
  if(pref.unavailable)notice.textContent='No se pudo leer tu preferencia. Se sugieren 60 minutos hasta que vuelvas a abrir el equipo.';
  const binding={panel,refresh(){input.value=String(pref.minutes);update();notice.textContent='Preferencia guardada. Las convocatorias ya fijadas se mantienen.';}};
  pref.editors.add(binding);
  button.onclick=async()=>{
   if(saving||!input.reportValidity())return;
   saving++;button.disabled=input.disabled=true;
   try{
    const minutes=await rpc('bm_pinto_coach_meeting_lead_220',{p_team:Number(team.id),p_minutes:input.valueAsNumber});
    if(!Number.isInteger(minutes))throw Error();
    pref.minutes=minutes;pref.unavailable=false;
    for(const editor of pref.editors){
     if(editor.panel.isConnected)editor.refresh();else pref.editors.delete(editor);
    }
   }catch{notice.textContent='No se pudo guardar la preferencia. Vuelve a intentarlo.';}
   finally{saving--;button.disabled=input.disabled=false;}
  };
  return panel;
 }
 function sourceChanged(plan,source){
  if(!plan)return false;
  if(plan.match_date!==source.date||plan.source_status!==source.status)return true;
  if(cut(plan.match_time)===cut(source.time))return false;
  // La hora oficial ya coincide con la corrección que confirmó el entrenador.
  return !(source.time&&plan.override_date===source.date&&cut(plan.override_time)===source.time);
 }
 async function prepare(feed,team){return {...feed,events:await Promise.all(feed.events.map(async source=>{const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(team.id+'|'+source.id)),key=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join(''),plan=team.plans?.find(p=>p.event_key===key),stale=sourceChanged(plan,source),valid=Boolean(plan?.confirmed&&!stale),e={...source,_source:source,_key:key,_plan:plan,_stale:stale,_confirmed:valid};
  if(valid){if(plan.override_date){e.date=plan.override_date;e.time=cut(plan.override_time);}e.status=plan.plan_status==='scheduled'?'pending':plan.plan_status;}
  return e;
 }))};}
 function attach(card,{event:e,team,canEdit=false,onChange}){
  const info=node('div',null,'match-confirmation');card.append(info);
  function display(){info.replaceChildren();const plan=e._plan,valid=e._confirmed;
   if(e._stale)info.append(node('p','Federación ha cambiado el partido. Pendiente de revisión por el entrenador.','match-notice'));
   const venue=valid?plan.venue:null;
   const grid=node('div',null,'match-details-grid'),venueBox=node('div',null,'match-detail match-detail-venue'),meetingBox=node('div',null,'match-detail match-detail-meeting');
   venueBox.append(node('span','Sede','match-detail-label'),node('p',venue?venue.name+' · '+venue.town:'Por confirmar','match-venue'+(venue?'':' match-detail-pending')));
   if(venue){venueBox.append(node('p',venue.address,'match-help'));const map=node('a','Cómo llegar ↗','match-map-link');map.href='https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(venue.name+', '+venue.address+', '+venue.town);map.target='_blank';map.rel='noopener noreferrer';venueBox.append(map);}
   else if(e._source.location)venueBox.append(node('p','Federación indica: '+e._source.location+'. Comprueba la dirección en su ficha oficial.','match-help'));
   const meeting=valid&&e.status==='pending'?plan.meeting_at:null;
   meetingBox.append(node('span','Convocatoria','match-detail-label'),node('p',meeting?meeting.slice(11,16):'Por confirmar','match-meeting'+(meeting?'':' match-detail-pending')));
   if(meeting&&plan.meeting_place)meetingBox.append(node('p','Punto de encuentro: '+plan.meeting_place,'match-help'));
   grid.append(venueBox,meetingBox);info.append(grid);
   const complete=e.status!=='pending'||Boolean(venue&&meeting&&e.time);info.append(node('p',valid?(complete?'✓ Información confirmada por el entrenador':'✓ Revisado por el entrenador · Hay datos por confirmar'):'Pendiente de confirmar por el entrenador',valid?'match-confirmation-status match-confirmed':'match-confirmation-status match-unconfirmed'));
   if(valid&&plan.override_date&&(e.date!==e._source.date||e.time!==e._source.time))info.append(node('p','Fecha y horario ajustados por el entrenador.','match-help'));
  }display();if(!canEdit)return;
  const details=node('details',null,'match-editor'),summary=node('summary','Gestionar y confirmar partido');details.append(summary);card.append(details);let loaded=false;
  details.addEventListener('toggle',async()=>{if(!details.open||loaded)return;loaded=true;details.append(node('p','Consultando pabellones…'));try{const pref=leadFor(team);const [venues]=await Promise.all([rpc('bm_pinto_coach_venues_186'),pref.ready]);if(!details.isConnected)return;details.replaceChildren(summary);editor(venues,pref);}catch{loaded=false;details.replaceChildren(summary,node('p','No se pudieron consultar los pabellones. Cierra y vuelve a abrir para reintentar.','match-notice'));}});
  function editor(venues,pref){
   const plan=e._plan,source=e._source,form=node('form'),fields=node('div',null,'match-editor-fields'),status=node('p');status.setAttribute('role','status');
   const field=(title,type,value='')=>{const label=node('label',title),input=node('input');input.type=type;input.value=value;label.append(input);fields.append(label);return input;};
   const date=field('Fecha del partido','date',e.date),time=field('Hora del partido','time',e.time||'');date.required=true;
   const label=node('label','Estado del partido'),state=node('select');for(const [v,t]of [['scheduled','Previsto'],['postponed','Aplazado · Nueva fecha por confirmar'],['cancelled','Cancelado']]){const o=node('option',t);o.value=v;state.append(o);}state.value=plan?.confirmed&&!e._stale?plan.plan_status:'scheduled';label.append(state);fields.append(label);
   const search=field('Buscar en el catálogo de pabellones','search');search.placeholder='Nombre del pabellón o municipio';const venueLabel=node('label','Pabellón de este partido'),venue=node('select');venueLabel.append(venue);fields.append(venueLabel);
   const venueHelp=node('p','Busca entre los pabellones guardados. Si falta uno, puedes añadirlo al catálogo.','match-help');venueHelp.setAttribute('role','status');fields.append(venueHelp);let chosen=plan?.venue?.id||'';
   function options(){const matches=venues.filter(v=>normalize(v.name+' '+v.town).includes(normalize(search.value)));venueHelp.textContent=search.value.trim()&&!matches.length?'No hay pabellones guardados que coincidan. Usa «Añadir pabellón al catálogo».':'Busca entre los pabellones guardados. Si falta uno, puedes añadirlo al catálogo.';venue.replaceChildren();const blank=node('option','Sede por confirmar');blank.value='';venue.append(blank);for(const v of venues.filter(v=>v.id===chosen||normalize(v.name+' '+v.town).includes(normalize(search.value)))){const o=node('option',v.name+' · '+v.town+' · '+v.address);o.value=v.id;venue.append(o);}venue.value=chosen;}
   options();search.oninput=options;venue.onchange=()=>{chosen=venue.value;};
   const storedMeeting=!e._stale&&plan?.meeting_at?.slice(0,10)===e.date?plan.meeting_at.slice(11,16):'';
   let autoMeeting=!storedMeeting;
   const meeting=field('Hora de convocatoria (mismo día)','time',storedMeeting),place=field('Punto de encuentro (opcional)','text',plan?.meeting_place||'');
   place.maxLength=200;
   const help=node('p',null,'match-help'),reset=node('button','Usar mi antelación','match-secondary');
   reset.type='button';
   function suggest(){
    const next=suggestedMeeting(time.value,pref.minutes);
    if(autoMeeting)meeting.value=next;
    reset.disabled=!next;
    help.textContent=(!time.value?'Hora del partido por confirmar. ':!next?'La antelación supera el tiempo disponible en el mismo día. Elige la hora manualmente. ':
     'Con '+pref.minutes+' min de antelación, la convocatoria sería a las '+next+'. ')+
     'Solo se mostrará a las familias cuando confirmes el partido.';
   }
   reset.onclick=()=>{autoMeeting=true;suggest();dirty.add(form);};
   meeting.addEventListener('input',()=>{autoMeeting=false;});
   time.addEventListener('input',suggest);
   suggest();
   details.append(preferencePanel(team,pref,suggest));
   form.append(fields,help,reset);
   const add=node('details',null,'match-venue-add');add.append(node('summary','Añadir pabellón al catálogo'));const extra=node('div',null,'match-editor-fields');
   const extraInput=(text,max)=>{const l=node('label',text),i=node('input');i.maxLength=max;l.append(i);extra.append(l);return i;};
   const name=extraInput('Nombre del pabellón',150),town=extraInput('Municipio',100),address=extraInput('Dirección completa',250),addButton=node('button','Guardar pabellón');addButton.type='button';
   addButton.onclick=async()=>{if(name.value.trim().length<3||town.value.trim().length<2||address.value.trim().length<4){status.textContent='Completa nombre, municipio y dirección del pabellón.';return;}addButton.disabled=true;saving++;try{const id=await rpc('bm_pinto_coach_add_venue_186',{p_name:name.value.trim(),p_town:town.value.trim(),p_address:address.value.trim()});if(!card.isConnected)return;venues=await rpc('bm_pinto_coach_venues_186');chosen=id;search.value='';options();add.open=false;dirty.add(form);status.textContent='Pabellón guardado. Confirma el partido para asignarlo.';}catch{status.textContent='No se pudo añadir el pabellón.';}finally{saving--;addButton.disabled=false;}};
   add.append(extra,addButton);form.append(add);
   const buttons=node('div',null,'match-calendar-actions'),save=node('button','Guardar y confirmar información'),unconfirm=node('button','Dejar por confirmar');save.type='submit';unconfirm.type='button';unconfirm.className='match-secondary';buttons.append(save,unconfirm);form.append(buttons,status);details.append(form);
   form.addEventListener('input',event=>{if(event.target!==search)dirty.add(form);});form.addEventListener('change',()=>dirty.add(form));
   async function persist(confirmed){if(saving)return;if(!form.reportValidity())return;const dateValue=date.value,timeValue=time.value||null,custom=dateValue!==source.date||timeValue!==cut(source.time);if(state.value==='scheduled'&&meeting.value&&timeValue&&meeting.value>timeValue){status.textContent='La convocatoria debe ser anterior o igual a la hora del partido.';meeting.focus();return;}
    save.disabled=true;unconfirm.disabled=true;saving++;try{const plans=await rpc('bm_pinto_coach_save_match_186',{p_team:Number(team.id),p_identity:source.id,p_date:source.date,p_time:cut(source.time),p_source_status:source.status,p_override_date:custom?dateValue:null,p_override_time:custom?timeValue:null,p_status:state.value,p_confirmed:confirmed,p_venue:venue.value||null,p_meeting:state.value==='scheduled'&&meeting.value?dateValue+'T'+meeting.value:null,p_place:place.value.trim(),p_expected:plan?.version||0});dirty.delete(form);if(!card.isConnected)return;team.plans=plans;onChange();}catch(error){status.textContent=error.code==='PT409'?'Otro entrenador ha modificado este partido. Vuelve a abrir el equipo para consultar los últimos datos.':'No se pudo guardar. Revisa la fecha, la convocatoria y el pabellón.';}finally{saving--;save.disabled=false;unconfirm.disabled=false;}
   }
   form.onsubmit=event=>{event.preventDefault();persist(true);};unconfirm.onclick=()=>persist(false);
  }
 }
 const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
 function canLeave(event){if(event.defaultPrevented)return;for(const form of dirty)if(!form.isConnected)dirty.delete(form);if(saving){event.preventDefault();return;}if(dirty.size&&!window.confirm('Hay cambios del partido sin guardar. ¿Quieres salir y descartarlos?'))event.preventDefault();else dirty.clear();}
 window.addEventListener('coach:select-team',canLeave);window.addEventListener('coach:leave-team',canLeave);window.addEventListener('coach:clear',()=>dirty.clear());window.addEventListener('beforeunload',event=>{for(const form of dirty)if(!form.isConnected)dirty.delete(form);if(dirty.size||saving){event.preventDefault();event.returnValue='';}});
 window.ClubMatchPlans={prepare,attach};
})();
