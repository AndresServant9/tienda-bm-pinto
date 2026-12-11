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
 function closeReview(){pending=null;if(get('campaignReview').open)get('campaignReview').close();get('campaignReview').hidden=true;get('campaignReviewBody').replaceChildren();lastFocus?.focus();}
 function clear(){epoch++;state=null;busy=false;closeReview();lastFocus=null;get('campaignCancel').disabled=false;get('campaignApply').disabled=true;get('campaignAdminRefresh').disabled=false;get('campaignCards').replaceChildren();get('campaignHistory').replaceChildren();get('campaignCurrent').textContent='';status('');}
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
  renderHistory();
 }
 async function refresh(){
  if(busy)return;const version=++epoch;status('Consultando campañas…');get('campaignAdminRefresh').disabled=true;
  try{
   const session=await window.ClubAuth.getSession();if(version!==epoch)return;
   if(!session||!await (window.ClubAuth.canManageClub?window.ClubAuth.canManageClub():window.ClubAuth.isAdmin()))throw Error('Esta sección requiere permisos de gestión del club.');
   if(version!==epoch)return;user=session.user.id;
   const data=await rpc('state');if(version!==epoch)return;
   if(data?.version!==194||!Array.isArray(data.seasons)||!Array.isArray(data.history))throw Error('La gestión de temporadas no está disponible todavía en este servidor.');
   state=data;render();status('Preparar una campaña no la abre. La apertura se realiza con una confirmación aparte.');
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
   const result=await rpc('apply',request.args);if(version!==epoch)return;
   if(result?.version!==194||result.state?.version!==194)throw Error('No se pudo confirmar el resultado. Puedes reintentar el mismo envío.');
   state=result.state;closeReview();render({[request.args.p_kind]:request.args.p_year});status('Cambio guardado.');window.dispatchEvent(new CustomEvent('club-campaigns-changed'));
  }catch(error){if(version===epoch)get('campaignReviewStatus').textContent=error.serverMessage||error.message;}
  finally{if(version===epoch){busy=false;get('campaignApply').disabled=!pending?.allowed;get('campaignCancel').disabled=false;if(state&&!pending)render({[request.args.p_kind]:request.args.p_year});}}
 }
 get('campaignAdminRefresh').addEventListener('click',refresh);get('campaignCancel').addEventListener('click',()=>{if(!busy)closeReview();});get('campaignApply').addEventListener('click',apply);
 get('campaignReview').addEventListener('cancel',event=>{event.preventDefault();if(!busy)closeReview();});
 window.ClubAuth.subscribe(session=>{const next=session?.user.id||null;if(next!==user){user=next;clear();}});
 window.ClubCampaignAdmin={refresh};
})();
