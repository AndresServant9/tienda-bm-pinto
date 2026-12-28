/* Gestión reservada al club. Las decisiones y los permisos se verifican en el servidor. */
(() => {
 'use strict';
 const get=id=>document.getElementById(id),label=year=>`${year}/${year+1}`;
 const kinds={registration:'Inscripciones',membership:'Socios'};
 const actions={save:'Guardar preparación',prepare:'Preparar dorsales',open:'Abrir campaña',close:'Cerrar nuevas solicitudes'};
 const money=new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'});
 const date=value=>value?new Intl.DateTimeFormat('es-ES',{day:'numeric',month:'long',year:'numeric'}).format(new Date(value+'T12:00:00Z')):'Sin fecha fijada';
 const element=(tag,text,className)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(className)e.className=className;return e;};
 let state=null,epoch=0,user=null,busy=false,pending=null,lastFocus=null;
 const rpc=(name,args={})=>window.ClubAuth.authorized('/rest/v1/rpc/bm_pinto_admin_campaign_'+name+'_194',args);
 function status(text,error=false){get('campaignAdminStatus').textContent=text;get('campaignAdminStatus').className=error?'campaign-error':'results-note';}
 function closeReview(){pending=null;get('campaignReviewBody').inert=false;if(get('campaignReview').open)get('campaignReview').close();get('campaignReview').hidden=true;get('campaignReviewBody').replaceChildren();lastFocus?.focus();}
 function clear(){epoch++;sportAdmin=false;state=null;busy=false;closeReview();lastFocus=null;get('campaignCancel').disabled=false;get('campaignApply').disabled=true;get('campaignAdminRefresh').disabled=false;get('campaignCards').replaceChildren();get('campaignHistory').replaceChildren();get('campaignCurrent').textContent='';status('');}
 function pairs(items){const dl=element('dl');for(const [title,value] of items){dl.append(element('dt',title),element('dd',value));}return dl;}
 function fees(season){const details=element('details'),list=element('ul');details.append(element('summary','Cuotas deportivas de referencia'));
  for(const category of season.rules.categories||[]){const total=category.installments.reduce((sum,n)=>sum+n,0);list.append(element('li',`${category.name}: ${money.format(total)} con pack · ${money.format(total-category.installments[0])} si ya tiene el pack`));}
  details.append(list,element('p','Antes de descuentos y del prorrateo que corresponda a cada inscripción.','results-note'));return details;
 }
 function renderHistory(){
  const list=get('campaignHistory');list.replaceChildren();
  if(!state.history.length){list.append(element('li','Todavía no hay cambios realizados desde este panel.'));return;}
  for(const item of state.history){const time=new Intl.DateTimeFormat('es-ES',{dateStyle:'short',timeStyle:'short'}).format(new Date(item.created_at));list.append(element('li',`${actions[item.operation]||item.operation} · ${kinds[item.kind]} ${item.season} · ${item.actor} · ${time}`));}
 }
 const sportRpc=(name,args={})=>window.ClubAuth.authorized('/rest/v1/rpc/bm_pinto_sport_'+name+'_257',args);
 let sportAdmin=false;
 function sportButton(cards){
  if(!sportAdmin||!state.seasons.some(s=>s.year===state.clubYear+1))return;
  const card=element('section',undefined,'campaign-card sport-card');
  const button=element('button','Revisar cambio deportivo','secondary');
  button.type='button';button.disabled=busy;
  button.addEventListener('click',()=>reviewSport(button));
  card.append(element('h3','Equipos y tienda · '+label(state.clubYear+1)),
   element('p','Revisa entrenadores y jugadores que doblan antes de cambiar la temporada del club. Los cambios se aplican solo al confirmar.'),button);
  cards.append(card);
 }
 async function reviewSport(button){
  if(busy||!state)return;
  const version=epoch;busy=true;button.disabled=true;status('Consultando las nuevas plantillas…');
  try{
   const plan=await sportRpc('preview');
   if(version!==epoch)return;
   if(plan?.year!==state.clubYear+1||!plan.token)throw Error('Actualiza las campañas antes de continuar.');
   const body=get('campaignReviewBody'),applyButton=get('campaignApply'),dialog=get('campaignReview');
   body.replaceChildren(element('h3','Cambio deportivo · '+label(plan.year)),
    element('p','Cambiarán los equipos, la asistencia, la tienda y las actividades. Se conservan las sesiones anteriores. Los calendarios se vinculan por separado.'));
   if(plan.reason)body.append(element('p',plan.reason,'campaign-warning'));
   if(plan.missing.length)body.append(element('p','Equipos anteriores sin plantilla nueva · '+plan.missing.join(', ')+'. Revisa sus asignaciones cuando tengan jugadores.','campaign-warning'));
   body.append(element('h4','Entrenadores'),element('p','Las propuestas aparecen marcadas. Puedes cambiarlas. Los permisos ya concedidos se conservan. A y B comparten entrenadores.'));
   const teams=[],players=[];
   function check(parent,text,checked=false,locked=false){
    const row=element('label',undefined,'sport-check'),box=element('input');
    box.type='checkbox';box.checked=checked;box.disabled=locked;box.addEventListener('change',update);
    row.append(box,element('span',text));parent.append(row);return box;
   }
   for(const g of plan.groups){
    const pair=['A','B'].includes(g.variant);
    if(pair&&teams.some(t=>t.g.k===g.k&&t.pair))continue;
    const groups=pair?plan.groups.filter(h=>h.k===g.k&&['A','B'].includes(h.variant)):[g];
    const section=element('fieldset'),options=[];
    section.append(element('legend',g.label+' · '+(groups.length>1?'A y B':g.variant||'Sin calendario')+' · '+g.n+' en plantilla'));
    for(const c of plan.coaches){
     const existing=groups.some(h=>h.assigned.includes(c.id));
     const box=check(section,c.label+(existing?' · Ya asignado':''),existing||groups.some(h=>h.suggested.includes(c.id)),existing);
     options.push({box,id:c.id});
    }
    teams.push({g,pair,options});body.append(section);
   }
   body.append(element('h4','Jugadores habituales de otros equipos'));
   if(!plan.players.length)body.append(element('p','Sin incorporaciones anteriores.'));
   for(const p of plan.players){
    const box=check(body,p.name+' · '+(p.origin?p.origin+' → ':'')+p.label+(p.reason?' · '+p.reason:''),false,!!p.reason);
    if(!p.reason)players.push({box,k:p.k,id:p.id});
   }
   const confirm=check(body,'He revisado las asignaciones y quiero activar '+label(plan.year)+'.');
   function update(){
    const coaches=teams.flatMap(({g,options})=>options.filter(o=>o.box.checked).map(o=>({k:g.k,fid:g.fid,id:o.id})));
    const missing=teams.some(t=>!t.options.some(o=>o.box.checked));
    const selected=players.filter(p=>p.box.checked).map(({k,id})=>({k,id}));
    pending={sport:true,allowed:!plan.reason&&!!teams.length&&!missing&&confirm.checked,args:{p_year:plan.year,p_token:plan.token,p_coaches:coaches,p_players:selected}};
    applyButton.disabled=busy||!pending.allowed;
    get('campaignReviewStatus').textContent=missing?'Asigna al menos un entrenador a cada equipo.':coaches.length+' asignaciones · '+selected.length+' incorporaciones';
   }
   lastFocus=button;applyButton.textContent='Activar temporada deportiva';busy=false;update();
   dialog.hidden=false;if(dialog.showModal)dialog.showModal();else dialog.setAttribute('open','');
   dialog.scrollTop=0;status('');
  }catch(error){if(version===epoch)status(error.serverMessage||error.message,true);}
  finally{if(version===epoch){busy=false;button.disabled=false;}}
 }

 function render(preferred={}){
  get('campaignCurrent').textContent=`Equipos y tienda: ${label(state.clubYear)} · Nuevas inscripciones: ${label(state.registrationYear)} · Nuevos socios: ${label(state.membershipYear)}`;
  const cards=get('campaignCards');cards.replaceChildren();
  for(const kind of Object.keys(kinds)){
   const card=element('section',undefined,'campaign-card');card.dataset.campaignKind=kind;card.append(element('h3',kinds[kind]));
   const wrapper=element('label','Temporada a gestionar'),select=element('select');select.id='campaignYear-'+kind;
   for(const season of state.seasons){const option=element('option',season.season);option.value=season.year;select.append(option);}
   const current=state[kind==='registration'?'registrationYear':'membershipYear'];select.value=preferred[kind]||Math.max(current,...state.seasons.map(s=>s.year));wrapper.append(select);card.append(wrapper);
   const body=element('div');card.append(body);cards.append(card);
   function details(){
    body.replaceChildren();const season=state.seasons.find(s=>s.year===Number(select.value)),part=season[kind];
    const badge=element('p',part.open?'Abierta al público':part.enabled?'Habilitada · fuera de plazo':'Cerrada',part.open?'campaign-badge is-open':'campaign-badge');body.append(badge);
    body.append(pairs([['Solicitudes de esta campaña',String(part.count)],['Campaña seleccionada',part.selected?'Sí':'No'],['Fin del plazo',date(part.until)],...(kind==='membership'?[['Cuota anual',money.format(season.rules.membershipFee)],['Validez del carné',date(season.validUntil)],['Plantilla oficial',season.templateExists?'Disponible':'Pendiente de subir']]:[['Pagos previstos',season.rules.paymentDates.map(d=>date(season.year+'-'+d)).join(' · ')],['Dorsales reservados',season.dorsals.fresh?String(season.dorsals.reserved)+' · actualizados':'Pendiente de preparar o actualizar']]) ]));
    if(kind==='registration'){body.append(fees(season));if(season.year<=state.clubYear){const definition=body.querySelector('dl');definition.lastElementChild.textContent=String(season.dorsals.sourceCount||0)+' en la temporada de equipos';}}
    const dateLabel=element('label','Fecha de apertura'),input=element('input');input.type='date';input.id='campaignFrom-'+kind;input.min=season.year+(kind==='membership'?'-06-01':'-01-01');input.max=part.until;input.value=part.from||input.min;input.disabled=part.enabled;dateLabel.append(input);body.append(dateLabel);
    if(kind==='membership')body.append(element('p','La siguiente temporada se puede abrir a partir del 1 de junio.','results-note'));
    const buttons=element('div',undefined,'actions');
    for(const operation of ['save',...(kind==='registration'?['prepare']:[]),'open','close']){
     const button=element('button',actions[operation],operation==='open'?'':'secondary');button.type='button';button.dataset.campaignAction=operation;
     button.disabled=busy||(operation==='close'?!(part.selected&&part.enabled):operation==='prepare'?part.enabled||season.year!==state.clubYear+1||part.count>0:operation==='save'?part.enabled:part.enabled&&part.selected);
     button.addEventListener('click',()=>{if(!input.checkValidity()){input.reportValidity();return;}review(kind,operation,season.year,input.value,button);});buttons.append(button);
    }
    body.append(buttons);
   }
   select.addEventListener('change',details);details();
  }
  sportButton(cards);renderHistory();
 }
 async function refresh(){
  if(busy)return;const version=++epoch;status('Consultando campañas…');get('campaignAdminRefresh').disabled=true;
  try{
   const session=await window.ClubAuth.getSession();if(version!==epoch)return;
   if(!session||!await (window.ClubAuth.canManageClub?window.ClubAuth.canManageClub():window.ClubAuth.isAdmin()))throw Error('Esta sección requiere permisos de gestión del club.');
   if(version!==epoch)return;user=session.user.id;
   const data=await rpc('state');if(version!==epoch)return;
   if(data?.version!==194||!Array.isArray(data.seasons)||!Array.isArray(data.history))throw Error('La gestión de temporadas no está disponible todavía en este servidor.');
   const admin=await window.ClubAuth.isAdmin?.();if(version!==epoch)return;sportAdmin=admin===true;state=data;render();status('Preparar una campaña no la abre. La apertura se realiza con una confirmación aparte.');
  }catch(error){if(version===epoch){state=null;get('campaignCards').replaceChildren();get('campaignHistory').replaceChildren();get('campaignCurrent').textContent='';status(error.serverMessage||error.message,true);}}
  finally{if(version===epoch)get('campaignAdminRefresh').disabled=false;}
 }
 async function review(kind,operation,year,from,button){
  if(busy||!state)return;busy=true;const version=epoch;button.disabled=true;status('Preparando la revisión…');
  try{
   const preview=await rpc('preview',{p_kind:kind,p_operation:operation,p_year:year,p_from:from||null});if(version!==epoch)return;
   if(preview?.version!==194||typeof preview.allowed!=='boolean'||!preview.token)throw Error('No se pudo preparar la revisión.');
   const content=get('campaignReviewBody');content.replaceChildren();content.append(element('h3',`${actions[operation]} · ${kinds[kind]} ${label(year)}`));
   content.append(pairs([['Campaña pública actual',label(preview.previousYear)],['Campaña elegida',label(year)],['Fecha de apertura',date(preview.from)],...(kind==='membership'?[['Cuota de socio',money.format(preview.target.rules.membershipFee)],['Validez del carné',date(preview.target.validUntil)]]:[['Pagos previstos',preview.target.rules.paymentDates.map(d=>date(year+'-'+d)).join(' · ')]])]));
   if(kind==='registration')content.append(fees(preview.target));
   content.append(element('p',operation==='save'?'Se guardará la fecha de preparación. La campaña pública actual sigue seleccionada y no habrá apertura automática.':operation==='prepare'?'Se conservarán los dorsales asignados para preparar la siguiente campaña. Los duplicados históricos se respetan.':operation==='close'?'Se cerrarán las nuevas solicitudes. Las fichas existentes, sus pagos y justificantes seguirán disponibles.':'Las nuevas solicitudes pasarán a la campaña elegida. Los equipos y la tienda conservan su temporada.'));
   for(const warning of preview.warnings||[])content.append(element('p',warning,'campaign-warning'));
   if(!preview.allowed)content.append(element('p',preview.reason,'campaign-error'));
   pending={args:{p_request_id:crypto.randomUUID(),p_kind:kind,p_operation:operation,p_year:year,p_from:from||null,p_expected:preview.token},allowed:preview.allowed};
   get('campaignApply').disabled=!preview.allowed;get('campaignApply').textContent=actions[operation];get('campaignReviewStatus').textContent='';lastFocus=button;
   const dialog=get('campaignReview');dialog.hidden=false;if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');status('');
  }catch(error){if(version===epoch)status(error.serverMessage||error.message,true);}
  finally{if(version===epoch){busy=false;button.disabled=false;}}
 }
 async function apply(){
  if(!pending?.allowed||busy)return;busy=true;const version=epoch,request=pending;get('campaignApply').disabled=true;get('campaignCancel').disabled=true;get('campaignReviewStatus').textContent='Aplicando el cambio…';
  try{
   if(request.sport)get('campaignReviewBody').inert=true;
   const result=request.sport?await sportRpc('apply',request.args):await rpc('apply',request.args);if(version!==epoch)return;
   if((request.sport?result?.year!==request.args.p_year:result?.version!==194)||result?.state?.version!==194)throw Error('No se pudo confirmar el resultado. Puedes reintentar el mismo envío.');
   state=result.state;closeReview();render({[request.args.p_kind]:request.args.p_year});status(request.sport?'Temporada deportiva activada. Revisa los calendarios de Federación.':'Cambio guardado.');window.dispatchEvent(new CustomEvent('club-campaigns-changed'));
  }catch(error){if(version===epoch)get('campaignReviewStatus').textContent=error.serverMessage||error.message;}
  finally{if(version===epoch){busy=false;get('campaignReviewBody').inert=false;get('campaignApply').disabled=!pending?.allowed;get('campaignCancel').disabled=false;if(state&&!pending)render({[request.args.p_kind]:request.args.p_year});}}
 }
 get('campaignAdminRefresh').addEventListener('click',refresh);get('campaignCancel').addEventListener('click',()=>{if(!busy)closeReview();});get('campaignApply').addEventListener('click',apply);
 get('campaignReview').addEventListener('cancel',event=>{event.preventDefault();if(!busy)closeReview();});
 window.ClubAuth.subscribe(session=>{const next=session?.user.id||null;if(next!==user){user=next;clear();}});
 window.ClubCampaignAdmin={refresh};
})();
