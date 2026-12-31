/* Ficha privada: relaciones familiares verificadas, sin copiar pedidos por hijo. */
(() => {
 'use strict';
 const auth=window.ClubAuth,params=new URLSearchParams(location.search),get=id=>document.getElementById(id);
 const rpc=(name,body={})=>auth.authorized('/rest/v1/rpc/'+name,body);
 const euro=new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'});
 const dates=value=>value&&/^\d{4}-\d{2}-\d{2}/.test(value)?value.slice(0,10).split('-').reverse().join('/'):'Sin fecha';
 const division=value=>({male:'Masculino',female:'Femenino',mixed:'Mixto'})[value]||value;
 const node=(tag,value,cls)=>{const el=document.createElement(tag);if(value!==undefined)el.textContent=value;if(cls)el.className=cls;return el;};
 const state={pending:'Pendiente',in_review:'En revisión',confirmed:'Confirmado',not_applicable:'No aplica',awaiting_transfer:'Pendiente de justificante',receipt_received:'En revisión por el club'};
 let generation=0,lastAccount,activePlayer,archive,isClubAdmin=false;
 const listToken=params.get('list'),listContext=params.get('return')==='datos-jugadores.html'&&typeof listToken==='string'&&/^[a-zA-Z0-9-]{10,80}$/.test(listToken);
 function familyPlayerLink(id,fallback){const query=new URLSearchParams({player:id,return:listContext&&isClubAdmin?'datos-jugadores.html':fallback});if(listContext&&isClubAdmin)query.set('list',listToken);return '/ficha-jugador?'+query;}
 function fields(target,values){const dl=node('dl');for(const [name,value]of values){if(value===undefined||value===null||value==='')continue;dl.append(node('dt',name),node('dd',String(value)));}target.append(dl);}
 function card(id,title){const section=get(id);section.replaceChildren(node('h2',title));return section;}
 function clear(){window.dispatchEvent(new Event('player:clear'));for(const id of ['playerTimeline','playerData','playerFamily','playerPayments','playerOrders','playerMemberships','familyRosterEntries'])get(id).replaceChildren();for(const id of ['playerData','playerSections','playerTabs','sourceLink','familyRoster'])get(id).hidden=true;get('playerTitle').textContent='Ficha del jugador';get('playerSubtitle').textContent='';get('playerAvatar').textContent='BP';get('familyAccountEmail').value='';archive=null;activePlayer=null;}
 function title(name,subtitle=''){get('playerTitle').textContent=name;get('playerAvatar').textContent=name.split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase();get('playerSubtitle').textContent=subtitle;}
 function minorBirth(birth){if(!/^\d{4}-\d{2}-\d{2}$/.test(birth||''))return false;const now=new Date(),limit=new Date(now.getFullYear()-18,now.getMonth(),now.getDate());return new Date(birth+'T00:00:00')>limit;}
 function profileDetails(profile,name,birth,minor=minorBirth(birth)){
  const box=card('playerData','Datos del jugador'),sports=profile.sports||{},detail=profile.details||{},old=profile.archive||{};
  title(name,[sports.category||old.category,division(sports.division||old.division),sports.dorsal&&'Dorsal '+sports.dorsal].filter(Boolean).join(' · '));
  fields(box,[['Nacimiento',dates(birth)],['Categoría',sports.category||old.category],['Equipo',sports.team==='national'?'Primera Nacional':sports.team==='standard'?'Equipo de la categoría':null],['Rama',division(sports.division||old.division)],['Dorsal',sports.dorsal],['Documento del jugador',detail.playerId],['Documento del Padre/Madre/Tutor',minor?detail.guardianId:null],['Documento según archivo',old.identifier],['Domicilio',detail.address||old.address],['Localidad',detail.town||old.town],['Teléfono',detail.phone||old.phone],['Tallas',sports.equipment?[sports.equipment.shirt,sports.equipment.trousers].filter(Boolean).join(' / '):[old.shirt,old.trousers].filter(Boolean).join(' / ')],['Nombre para la equipación',sports.equipment?.printName||old.printName]]);
  if(detail.authorizations){const list=node('details');list.append(node('summary','Autorizaciones e información de salud'));fields(list,[['Actividades fuera del pabellón',detail.authorizations.outings],['Transporte con el equipo',detail.authorizations.transport],['Publicación de imágenes',detail.authorizations.images],['Información de salud',detail.health]]);box.append(list);}
  box.hidden=false;
 }



 function editHistoryTools(target,args){
  const box=node('details',undefined,'player-edit-history'),summary=node('summary','Historial de cambios'),status=node('p'),list=node('div'),actions=node('div',undefined,'player-actions'),previous=node('button','Anterior'),next=node('button','Siguiente');previous.type=next.type='button';status.setAttribute('role','status');actions.append(previous,next);box.append(summary,status,list,actions);target.append(box);let offset=0,loaded=false,busy=false;const current=generation;
  const labels={name:'Nombre y apellidos',birth:'Nacimiento',document:'DNI/NIE del jugador',address:'Dirección',town:'Localidad',phone:'Teléfono',category:'Categoría',division:'Rama',team:'Equipo',shirt:'Talla de camiseta',trousers:'Talla de pantalón',printName:'Nombre para la equipación'};
  const value=(key,v)=>v===null||v===''?'Sin dato':key==='birth'?dates(v):key==='division'?division(v):key==='team'?({national:'Primera Nacional',standard:'Equipo de la categoría'})[v]||v:String(v);
  async function load(){if(busy)return;busy=true;previous.disabled=next.disabled=true;status.textContent='Consultando cambios…';try{const data=await rpc('bm_pinto_player_edit_history_219',{...args,p_offset:offset});if(current!==generation||!box.isConnected)return;loaded=true;list.replaceChildren();for(const row of data.rows){const article=node('article');article.append(node('h3',row.actor),node('p',new Intl.DateTimeFormat('es-ES',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Madrid'}).format(new Date(row.at)),'player-empty'));for(const change of row.changes){const entry=node('div',undefined,'player-edit-change');entry.append(node('strong',labels[change.field]||change.field),node('span','Antes: '+value(change.field,change.before)),node('span','Después: '+value(change.field,change.after)));article.append(entry);}if(!row.changes.length)article.append(node('p','Datos revisados sin cambios.'));list.append(article);}status.textContent=data.total?data.total+' cambios registrados':'Todavía no hay cambios de datos registrados desde la aplicación.';previous.disabled=offset===0;next.disabled=offset+25>=data.total;actions.hidden=data.total<=25;}catch{if(current===generation&&box.isConnected){status.textContent='No se pudo consultar el historial. Cierra y vuelve a abrir para reintentar.';loaded=false;}}finally{busy=false;}}
  box.addEventListener('toggle',()=>{if(box.open&&!loaded)void load();});previous.onclick=()=>{offset=Math.max(0,offset-25);void load();};next.onclick=()=>{offset+=25;void load();};
 }
 function editPlayerTools(target,args,reload){
  const box=node('section',undefined,'player-editor'),open=node('button','Editar datos'),status=node('p');open.type='button';status.setAttribute('role','status');box.append(open,status);target.querySelector('h2').after(box);
  const current=generation,user=auth.current()?.user?.id,valid=()=>current===generation&&user===auth.current()?.user?.id&&box.isConnected;
  open.onclick=async()=>{open.disabled=true;status.textContent='Cargando datos…';try{const info=await rpc('bm_pinto_edit_player_218',args);if(!valid())return;status.textContent='';const form=node('form'),grid=node('div',undefined,'player-edit-grid');form.className='player-edit-form';
   const values=info.values;
   const choices={category:[['Prebenjamín','Prebenjamín'],['Benjamín','Benjamín'],['Alevín','Alevín'],['Infantil','Infantil'],['Cadete','Cadete'],['Juvenil','Juvenil'],['Sénior','Sénior']],division:[['male','Masculino'],['female','Femenino']],team:[['standard','Equipo de la categoría'],['national','Primera Nacional']]};
   function canonical(key,value){if(key==='category'){const text=String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();return text.includes('nacional')||text.includes('territorial')?'Sénior':choices.category.find(([v])=>text.startsWith(v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()))?.[0]||'';}if(key==='division')return ({Masculino:'male',Femenino:'female'})[value]||value;return value||'';}
   for(const [key,label,type]of [['name','Nombre y apellidos','text'],['birth','Fecha de nacimiento','date'],['document','Documento del jugador (DNI/NIE)','text'],['address','Dirección','text'],['town','Localidad','text'],['phone','Teléfono de contacto de la ficha','tel'],['category','Categoría','select'],['division','Rama','select'],['team','Equipo','select'],['shirt','Talla de camiseta','text'],['trousers','Talla de pantalón','text'],['printName','Nombre para la equipación','text']]){const field=node('label',label),input=node(type==='select'?'select':'input');input.name=key;if(type==='select'){input.append(new Option('Selecciona',''));for(const [v,t]of choices[key])input.append(new Option(t,v));}else input.type=type;input.value=canonical(key,values[key]);input.required=['name','birth','category','division','team'].includes(key);if(type!=='select')input.maxLength=key==='name'?120:180;if(type==='date'){input.min='1900-01-01';input.max=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid'}).format(new Date());}field.append(input);grid.append(field);}
   const note=node('p','El DNI/NIE del jugador es opcional si no tiene uno propio. El documento del tutor y los datos de acceso se gestionan por separado.','player-empty');
   const confirm=node('label',undefined,'player-edit-confirm'),check=node('input');check.type='checkbox';check.required=true;confirm.append(check,node('span','He revisado los datos y los posibles cambios de categoría o equipo.'));
   const actions=node('div',undefined,'player-actions'),save=node('button','Guardar cambios'),cancel=node('button','Cancelar');save.type='submit';cancel.type='button';cancel.className='player-edit-cancel';cancel.onclick=()=>{form.remove();open.disabled=false;open.hidden=false;status.textContent='';};actions.append(save,cancel);form.append(grid,note,confirm,actions);box.append(form);open.hidden=true;grid.querySelector('input').focus();
   form.onsubmit=async event=>{event.preventDefault();if(!form.reportValidity())return;save.disabled=true;cancel.disabled=true;status.textContent='Guardando…';const data={};for(const input of grid.querySelectorAll('input,select'))data[input.name]=input.value.trim();try{await rpc('bm_pinto_edit_player_218',{...args,p_values:data,p_expected:info.revision,p_review:check.checked});if(valid()){await reload();if(current===generation)get('playerStatus').textContent='Datos del jugador actualizados.';}}catch(error){if(valid())status.textContent=['PT409','PT422'].includes(error.code)?error.message:'No se pudieron guardar los cambios. Vuelve a intentarlo.';}finally{save.disabled=false;cancel.disabled=false;}};
  }catch{if(valid()){status.textContent='No se pudo cargar la edición. Inténtalo de nuevo.';open.disabled=false;}}};
 }
 async function withdrawalTools(target,args){
  const box=node('details'),summary=node('summary','Dar de baja');box.className='player-withdrawal';box.append(summary);target.append(box);
  const status=node('p','Consultando estado…');status.setAttribute('role','status');box.append(status);
  const user=auth.current()?.user?.id,current=generation,valid=()=>current===generation&&user===auth.current()?.user?.id&&box.isConnected;
  async function refresh(){try{const info=await rpc('bm_pinto_player_withdrawal_214',args);if(!valid())return;box.replaceChildren(summary,status);status.textContent='';
   if(info.withdrawn_on){summary.textContent='Baja del jugador';box.open=true;box.append(node('p','Baja registrada desde el '+dates(info.withdrawn_on)+' · '+info.season,'player-note'));if(info.reason)box.append(node('p',info.reason));}
   for(const dorsal of info.dorsals||[])box.append(node('p','Dorsal '+dorsal.number+' · '+(dorsal.released?'Liberado':'Reservado hasta '+dates(dorsal.reserved_until))));
   const pending=(info.dorsals||[]).some(d=>!d.released);
   if(info.withdrawn_on&&(!info.can_release||!pending))return;
   const form=node('form'),day=node('input');form.className='withdrawal-form';day.type='date';day.required=true;day.min=info.season.slice(0,4)+'-07-01';day.max=info.today<info.end_date?info.today:info.end_date;day.value=info.withdrawn_on||day.max;day.disabled=Boolean(info.withdrawn_on);const dateLabel=node('label','Fecha de baja');dateLabel.append(day);
   const reason=node('textarea');reason.maxLength=300;reason.rows=2;reason.value=info.reason||'';const reasonLabel=node('label','Motivo (opcional)');reasonLabel.className='withdrawal-reason';reason.placeholder='Puedes indicar por qué deja el equipo';reasonLabel.append(reason);
   const numberLabel=node('fieldset');numberLabel.className='withdrawal-options';numberLabel.append(node('legend','¿Qué hacemos con el dorsal?'));let release=false;
   for(const [value,title,help]of [['reserve','Reservar dorsal','Se mantiene reservado hasta el '+dates(info.end_date)+'.'],['release','No reservar: liberar dorsal','Queda disponible para otra persona según las reglas de categoría.']]){const option=node('label'),radio=node('input'),copy=node('span');option.className='withdrawal-option';radio.type='radio';radio.name='dorsalAction';radio.value=value;radio.checked=info.withdrawn_on?value==='release':value==='reserve';radio.disabled=value==='release'&&!info.can_release||Boolean(info.withdrawn_on);radio.onchange=()=>{release=value==='release';};copy.append(node('strong',title),node('small',help));option.append(radio,copy);numberLabel.append(option);}if(info.withdrawn_on)release=true;
   const confirm=node('input');confirm.type='checkbox';confirm.required=true;const confirmLabel=node('label');confirmLabel.className='withdrawal-confirm';confirmLabel.append(confirm,node('span',info.withdrawn_on?'Confirmo que quiero liberar el dorsal reservado.':'Confirmo la baja deportiva de este jugador.'));
   const button=node('button',info.withdrawn_on?'Liberar dorsal reservado':'Registrar baja');button.type='submit';
   form.append(dateLabel,reasonLabel,numberLabel,node('p','Se conserva el historial, las cuotas y las asistencias guardadas. La cuenta y la condición de socio se gestionan por separado.','player-empty'),confirmLabel,button);box.append(form);
   form.onsubmit=async event=>{event.preventDefault();if(!form.reportValidity())return;button.disabled=true;status.textContent='Guardando…';try{await rpc('bm_pinto_withdraw_player_214',{...args,p_day:day.value,p_reason:reason.value.trim(),p_release:release,p_expected:info.version});if(!valid())return;await refresh();if(valid())status.textContent='Cambio guardado.';}catch(error){if(valid())status.textContent=error.code==='PT409'?'La ficha ha cambiado. Cierra y vuelve a abrirla para actualizar.':'No se pudo guardar. Revisa la fecha y tus permisos.';}finally{button.disabled=false;}};
  }catch{if(valid())status.textContent='No se pudo consultar la baja. Vuelve a abrir la ficha.';}}
  await refresh();
 }
 function renderPersonalLinks(data){
  const box=card('playerFamily','Compras y cuenta del jugador');
  box.append(node('p','Los pedidos de esta ficha corresponden únicamente a los correos confirmados del jugador.','player-note'));
  if(data.personal_account_email)fields(box,[['Cuenta propia autorizada',data.personal_account_email]]);
  else box.append(node('p','No hay una cuenta propia autorizada para consultar esta ficha.'));
  for(const contact of data.personal_contacts||[]){const article=node('article');article.append(node('h3',contact.email),node('p',contact.confirmed?'Correo de compras confirmado':'Correo de compras desvinculado'));
   if(data.admin&&contact.confirmed&&!contact.from_account){const button=node('button','Desvincular este correo de compras'),status=node('p');status.setAttribute('role','status');button.type='button';button.onclick=async()=>{button.disabled=true;const current=generation;try{await rpc('bm_pinto_revoke_player_purchases',{p_player_id:data.player.id,p_email:contact.email});await loadDossier(data.player.id,current);}catch{status.textContent='No se pudo desvincular. Si es el correo de su cuenta, revisa la autorización de acceso.';}finally{button.disabled=false;}};article.append(button,status);}box.append(article);}
  if(!data.admin)return;
  const purchases=node('details');purchases.append(node('summary','Vincular compras del jugador'),node('p','Puede haber comprado como invitado. Confirmar este correo reúne sus pedidos en esta ficha, sin crear una cuenta ni autorizar un inicio de sesión.'));
  const label=node('label','Correo del jugador utilizado en la tienda'),input=node('input');input.type='email';input.required=true;input.maxLength=254;input.autocomplete='off';label.append(input);
  const button=node('button','Confirmar correo de compras'),status=node('p');status.setAttribute('role','status');button.type='button';button.onclick=async()=>{if(!input.reportValidity())return;button.disabled=true;const current=generation;try{const result=await rpc('bm_pinto_confirm_player_purchases',{p_player_id:data.player.id,p_email:input.value.trim()});await loadDossier(data.player.id,current);if(current===generation)get('playerStatus').textContent='Correo confirmado. '+(Number.isInteger(result.orders)?result.orders+' pedido(s) vinculado(s) al jugador. ':'')+'No se ha concedido acceso para iniciar sesión.';}catch(error){status.textContent=error.code==='PT409'?'El correo ya está vinculado a otro jugador. El club debe revisar la identidad.':'No se pudo vincular. Revisa el correo del jugador.';}finally{button.disabled=false;}};
  purchases.append(label,button,status);box.append(purchases);
  const access=node('details');access.append(node('summary','Autorizar cuenta propia del jugador'),node('p','Esta acción permite consultar la ficha al titular de una cuenta verificada. Su DNI/NIE debe coincidir con el del jugador. Es independiente del vínculo de compras.'));
  const accountLabel=node('label','Correo de la cuenta verificada del jugador'),accountInput=node('input');accountInput.type='email';accountInput.required=true;accountInput.autocomplete='off';accountLabel.append(accountInput);
  const accountButton=node('button','Autorizar acceso a su ficha'),accountStatus=node('p');accountStatus.setAttribute('role','status');accountButton.type='button';accountButton.onclick=async()=>{if(!accountInput.reportValidity())return;accountButton.disabled=true;const current=generation;try{await rpc('bm_pinto_link_player_account',{p_player_id:data.player.id,p_email:accountInput.value.trim()});await loadDossier(data.player.id,current);}catch{accountStatus.textContent='No se pudo autorizar. Revisa que la cuenta esté verificada, que su DNI/NIE coincida y que la ficha no tenga ya otra cuenta.';}finally{accountButton.disabled=false;}};access.append(accountLabel,accountButton,accountStatus);box.append(access);
 }
 function memberBadge(status,season,prefix=''){
  const labels={active:'Socio/a de '+season,pending:'Solicitud pendiente de validar',not_found:'No consta como socio/a de '+season,unknown:'Pendiente de comprobar',review:'Datos por revisar en el club',pending_link:'Relación pendiente de confirmar'};
  return node('span',(prefix?prefix+': ':'')+(labels[status?.status]||labels.unknown),'member-badge member-'+(status?.status||'unknown'));
 }
 function renderMemberships(data,minor){
  const info=data.membership_state,members=card('playerMemberships',info?'Socios · '+info.season:'Socios relacionados');
  if(info){
   const summary=node('div',undefined,'player-membership-summary');summary.append(memberBadge(info.player,info.season,'Jugador'));
   for(const person of info.guardians||[])summary.append(node('span',({mother:'Madre socia',father:'Padre socio',guardian:'Responsable socio/a'})[person.relationship]+': '+person.name,'member-badge member-active'));
   get('playerData').querySelector('h2').after(summary);
   const own=node('article');own.append(node('h3',data.player.name),memberBadge(info.player,info.season));members.append(own);
   if(minor){const section=node('div');section.append(node('h3','Responsables socios de esta temporada'));
    if(!info.guardians?.length)section.append(node('p','No hay responsables socios confirmados con los datos vinculados.','player-empty'));
    for(const person of info.guardians||[])section.append(node('p',person.name+' · '+({mother:'Madre',father:'Padre',guardian:'Padre/Madre/Tutor'})[person.relationship],'member-guardian'));
    members.append(section);}
   members.append(node('p','Estado comprobado en el padrón de la temporada y las solicitudes validadas. Una solicitud pendiente no acredita ser socio.','player-empty'));
  }
  if(data.memberships.length){const requests=node('details');requests.append(node('summary','Solicitudes de socio relacionadas'));
   for(const m of data.memberships){const article=node('article');article.append(node('h3',m.name||'Solicitud de socio'),node('p',[m.kind==='renew'?'Renovación':'Alta',m.season].join(' · ')),node('p',m.rejected_at?'Rechazada':m.approved_at?'Validada':m.awaiting_receipt?'Pendiente de justificante':'Pendiente de revisión'));requests.append(article);}members.append(requests);
  }else if(!info)members.append(node('p','El estado de socio no está disponible. Actualiza la ficha para comprobarlo.','player-empty'));
 }
 function receiptButton(id,payment){
  const button=(window.marcarArchivo || (button => button))(node('button','Descargar justificante'),'Inscripciones',[id,payment.schedule,payment.installment].join(':')),feedback=node('span');button.type='button';feedback.setAttribute('role','status');
  button.onclick=async()=>{const current=generation;button.disabled=true;feedback.textContent='';try{
   const receipt=await rpc('bm_pinto_download_registration_test_receipt',{p_id:id,p_schedule:payment.schedule,p_installment:payment.installment});if(current!==generation)return;
   const extension=({'application/pdf':'pdf','image/jpeg':'jpg','image/png':'png'})[receipt?.mime];if(!extension||!receipt.file)throw Error('Archivo no disponible');
   const bytes=Uint8Array.from(atob(receipt.file),c=>c.charCodeAt(0)),url=URL.createObjectURL(new Blob([bytes],{type:receipt.mime})),link=node('a');link.href=url;link.download='justificante-pago-'+payment.installment+'.'+extension;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }catch{if(current===generation)feedback.textContent='No se pudo descargar. Revisa tu acceso o actualiza la ficha.';}finally{button.disabled=false;}};
  const actions=node('div',undefined,'player-actions');actions.append(button,feedback);return actions;
 }
 function renderPayments(data){
  const box=card('playerPayments','Inscripciones y cuotas'),refresh=node('button','Actualizar cuotas');refresh.type='button';refresh.className='payment-refresh';refresh.onclick=async()=>{refresh.disabled=true;try{await loadDossier(data.player.id,generation);}catch{get('playerStatus').textContent='No se pudieron actualizar las cuotas. Vuelve a intentarlo.';}finally{refresh.disabled=false;}};box.append(refresh);
  const old=data.player.profile.archive||{};
  if(!data.registrations.length){
   box.append(node('p',old.paymentState||'No hay cuotas de inscripción vinculadas.','player-empty'));
   box.append(node('p','El archivo anterior no contiene un desglose de cuotas conciliadas. No se pueden calcular lo pagado y lo pendiente a partir del justificante.','player-note'));
  }
  for(const r of data.registrations){const article=node('article');article.append(node('h3',r.player.category||'Inscripción'));
   if(r.shared)article.append(node('p','Esta inscripción incluye varios jugadores. Los importes corresponden a la inscripción compartida.','player-note'));
   const p=r.payments;if(!p){article.append(node('p','El detalle de pagos no está disponible.'));box.append(article);continue;}
   if(p.agreement_pending){article.append(node('p','Acuerdo de pago pendiente de concretar con el club.','player-note'));box.append(article);continue;}
   const totals=node('div',undefined,'payment-totals');for(const [label,value,cls] of [['Total',p.total,''],['Pagado',p.confirmed,'payment-paid'],['En revisión',p.in_review,'payment-review'],['Pendiente',p.pending,'payment-pending']]){const item=node('div',undefined,cls);item.append(node('span',label),node('strong',euro.format(Number(value)||0)));totals.append(item);}article.append(totals);
   const list=node('div',undefined,'payment-list');for(const [index,payment] of (p.installments||[]).filter(i=>Number(i.amount)>0).entries()){
    const line=node('div',undefined,'payment-row'),head=node('div',undefined,'payment-row-heading');head.append(node('strong','Pago '+(index+1)),node('strong',euro.format(payment.amount)),node('span',state[payment.status]||payment.status,'payment-state payment-'+payment.status));line.append(head);
    line.append(node('p',payment.due_on?'Vencimiento · '+dates(payment.due_on):'Sin vencimiento'));
    if(payment.confirmed_at)line.append(node('p','Confirmado el '+dates(payment.confirmed_at),'player-empty'));
    else if(payment.receipt_received_at)line.append(node('p','Justificante recibido el '+dates(payment.receipt_received_at),'player-empty'));
    if(payment.receipt_received_at)line.append(receiptButton(r.registration_id,payment));const event=window.ClubCalendar?.eventFor(r.registration_id,payment,index+1);if(event)line.append(window.ClubCalendar.controls([event]));list.append(line);
   }article.append(list);const events=window.ClubCalendar?.eventsFor([r]);if(events?.length>1)article.append(window.ClubCalendar.controls(events));
   if(p.mode==='demand'&&Number(p.pending)>0)article.append(node('p','Saldo pendiente sin vencimiento: '+euro.format(p.pending),'player-note'));box.append(article);
  }
  if(old.receiptLink){try{const url=new URL(old.receiptLink);if(url.protocol==='https:'&&['drive.google.com','docs.google.com'].includes(url.hostname)){const link=node('a','Abrir justificante del formulario anterior');link.href=url.href;link.target='_blank';link.rel='noopener noreferrer';const actions=node('div',undefined,'player-actions');actions.append(link);box.append(actions,node('p','Este justificante no confirma por sí solo el ingreso.','player-empty'));}}catch{}}
 }
 function render(data){
  const minor=data.is_minor??data.orders_scope==='family';
  activePlayer=data;archive=null;get('sourceLink').hidden=true;get('familyRoster').hidden=true;get('playerStatus').textContent='';
  profileDetails(data.player.profile,data.player.name,data.player.birth,minor);
  if(data.admin)editHistoryTools(get('playerData'),{p_player_id:data.player.id,p_history_row:null});
  if(data.admin)editPlayerTools(get('playerData'),{p_player_id:data.player.id,p_history_row:null},()=>loadDossier(data.player.id,generation));
  if(data.admin)void withdrawalTools(get('playerData'),{p_player_id:data.player.id,p_history_row:null});
  if(data.photo&&['image/jpeg','image/png'].includes(data.photo.mime)&&/^[A-Za-z0-9+/=]+$/.test(data.photo.base64)){const img=node('img');img.src='data:'+data.photo.mime+';base64,'+data.photo.base64;img.alt='';img.style.cssText='width:100%;height:100%;object-fit:cover;border-radius:50%';get('playerAvatar').replaceChildren(img);}
  const photoTools=node('details');photoTools.append(node('summary',data.photo?'Cambiar o quitar foto':'Añadir foto (opcional)'));const label=node('label','Foto JPG o PNG'),file=node('input');file.type='file';file.accept='image/jpeg,image/png';label.append(file);const photoStatus=node('p');photoStatus.setAttribute('role','status');photoTools.append(label,photoStatus);
  file.onchange=async()=>{const source=file.files?.[0];if(!source)return;if(source.size>5*1024*1024||!['image/jpeg','image/png'].includes(source.type)){photoStatus.textContent='Selecciona una foto JPG o PNG de hasta 5 MB.';return;}file.disabled=true;try{const payload=await resizePhoto(source);await rpc('bm_pinto_set_player_photo',{p_player_id:data.player.id,p_image:payload});await loadDossier(data.player.id,generation);}catch{photoStatus.textContent='No se pudo guardar la foto. Prueba con otro archivo.';}finally{file.disabled=false;}};
  if(data.photo){const remove=node('button','Quitar foto');remove.type='button';remove.onclick=async()=>{remove.disabled=true;try{await rpc('bm_pinto_set_player_photo',{p_player_id:data.player.id,p_image:null});await loadDossier(data.player.id,generation);}catch{photoStatus.textContent='No se pudo quitar la foto.';}finally{remove.disabled=false;}};photoTools.append(remove);}get('playerData').append(photoTools);
  get('playerTabs').querySelector('a[href="#playerFamily"]').textContent=minor?'Familia':'Compras y cuenta';
  get('playerTabs').querySelector('a[href="#playerOrders"]').textContent=minor?'Pedidos familiares':'Pedidos del jugador';
  if(minor){
  const family=card('playerFamily',(data.family.name||'Familia').replace(/^Familia de Familia de /,'Familia de '));
  const siblingLinks=node('div',undefined,'player-actions');for(const p of data.siblings){const a=node('a',p.name);a.href=familyPlayerLink(p.id,data.admin?'panel.html':'mis-inscripciones.html');siblingLinks.append(a);}family.append(siblingLinks);
  for(const c of data.contacts){const article=node('article');article.append(node('h3',c.name));if(data.membership_state)article.append(memberBadge(data.membership_state.contacts?.[c.id],data.membership_state.season));fields(article,[['Relación',({father:'Padre',mother:'Madre',guardian:'Padre/Madre/Tutor',self:'Titular',account:'Cuenta familiar'})[c.relationship]||c.relationship],['Correo',c.email],['Teléfono',c.phone],['Vínculo',c.confirmed?'Relación confirmada':'Pendiente de confirmar por el club'],['Cuenta de acceso',c.has_account?'Cuenta familiar autorizada':'Este contacto no tiene acceso de cuenta']]);if(data.admin&&c.id&&c.confirmed&&!c.has_account){if(c.email && ['mother','father','guardian'].includes(c.relationship)){
     const authorize=node('button','Autorizar cuenta familiar');
     authorize.type='button';
     const result=node('p');result.setAttribute('role','status');
     authorize.onclick=async()=>{
      if(!window.confirm('¿Has comprobado que '+c.email+' pertenece a '+c.name+' y puede consultar las fichas de todos los menores de esta familia, sus pagos y los pedidos familiares?'))return;
      authorize.disabled=true;
      try{
       await rpc('bm_pinto_link_family_account',{p_family_id:data.family.id,p_email:c.email});
       await loadDossier(data.player.id,generation);
      }catch{result.textContent='Comprueba que el correo esté verificado y que la cuenta no pertenezca a otra familia.';}
      finally{authorize.disabled=false;}
     };
     article.append(authorize,result);
    }
    const revoke=node('button','Desvincular compras de este contacto');revoke.type='button';const message=node('p');message.setAttribute('role','status');revoke.onclick=async()=>{revoke.disabled=true;try{await rpc('bm_pinto_revoke_family_contact',{p_contact_id:c.id});await loadDossier(data.player.id,generation);}catch{message.textContent='No se pudo desvincular. Si tiene una cuenta autorizada, el club debe revisar su acceso.';}finally{revoke.disabled=false;}};article.append(revoke,message);}family.append(article);}
  if(data.admin){
   const contactTools=node('details');contactTools.append(node('summary','Añadir responsable o correo de compras'));
   contactTools.append(node('p','Puede haber comprado como invitado, sin cuenta del club. Al confirmar el correo, sus pedidos se verán en las fichas de los hijos menores de esta familia. Este vínculo no permite iniciar sesión.','player-note'));
   const nameLabel=node('label','Nombre (opcional)'),nameInput=node('input');nameInput.maxLength=120;nameInput.autocomplete='off';nameLabel.append(nameInput);
   const emailLabel=node('label','Correo utilizado en los pedidos'),emailInput=node('input');emailInput.type='email';emailInput.required=true;emailInput.maxLength=254;emailInput.autocomplete='off';emailLabel.append(emailInput);
   const relationLabel=node('label','Relación con los jugadores'),relationInput=node('select');for(const [value,text] of [['guardian','Padre/Madre/Tutor'],['father','Padre'],['mother','Madre']]){const option=node('option',text);option.value=value;relationInput.append(option);}relationLabel.append(relationInput);
   const contactButton=node('button','Confirmar contacto y vincular compras');contactButton.type='button';const contactStatus=node('p');contactStatus.setAttribute('role','status');
   contactButton.onclick=async()=>{if(!emailInput.reportValidity())return;contactButton.disabled=true;const current=generation;try{const result=await rpc('bm_pinto_confirm_family_contact',{p_family_id:data.family.id,p_email:emailInput.value.trim(),p_name:nameInput.value.trim()||null,p_relationship:relationInput.value});await loadDossier(data.player.id,current);if(current===generation)get('playerStatus').textContent='Contacto confirmado. '+(Number.isInteger(result.orders)?result.orders+' pedido(s) asociado(s) al correo. ':'')+'No se ha concedido acceso para iniciar sesión.';}catch(error){contactStatus.textContent=error.code==='PT409'?'Ese correo necesita revisión: ya figura en otra familia o hay varios contactos coincidentes.':'No se pudo confirmar el contacto. Revisa el correo y vuelve a intentarlo.';}finally{contactButton.disabled=false;}};
   contactTools.append(nameLabel,emailLabel,relationLabel,contactButton,contactStatus);family.append(contactTools);
  }
  if(data.admin){const details=node('details');details.append(node('summary','Confirmar otra cuenta de esta familia'));const label=node('label','Correo de la cuenta verificada'),input=node('input');input.type='email';input.autocomplete='off';label.append(input);const button=node('button','Vincular cuenta familiar');button.type='button';const status=node('p');status.setAttribute('role','status');button.onclick=async()=>{if(!input.value||!input.reportValidity())return;button.disabled=true;try{await rpc('bm_pinto_link_family_account',{p_family_id:data.family.id,p_email:input.value.trim()});await loadDossier(data.player.id,generation);}catch{status.textContent='No se pudo vincular. Revisa que la cuenta esté verificada y no pertenezca a otra familia.';}finally{button.disabled=false;}};details.append(label,button,status);family.append(details);}
  }else renderPersonalLinks(data);
  renderPayments(data);
  const ordersVisible=data.orders_allowed!==false;get('playerOrders').hidden=!ordersVisible;get('playerTabs').querySelector('[href="#playerOrders"]').hidden=!ordersVisible;const orders=card('playerOrders',data.orders_scope==='family'?'Pedidos familiares':'Pedidos del jugador');if(data.orders_scope==='family')orders.append(node('p','Son los mismos pedidos en las fichas de todos los hijos menores. Cada compra se registra una sola vez.','player-note'));
  if(data.orders.length===100)orders.append(node('p','Se muestran los 100 pedidos más recientes.','player-note'));
  if(!data.orders.length)orders.append(node('p',minor?'No hay pedidos vinculados a los correos confirmados de esta familia.':'No hay pedidos vinculados a los correos confirmados del jugador.','player-empty'));
  for(const o of data.orders){const article=node('article');article.append(node('h3',o.reference),node('p',[o.recipient,dates(o.created_at),state[o.payment_status]||o.payment_status].join(' · ')),node('p',euro.format(o.total_cents/100),'player-money'));const details=node('details');details.append(node('summary','Ver prendas'));for(const l of o.lines)details.append(node('p',[l.garment,l.size,l.quantity+' ud.',l.printed_name,l.printed_number&&'Dorsal '+l.printed_number].filter(Boolean).join(' · ')));article.append(details);orders.append(article);}
  renderMemberships(data,minor);
  if(window.ClubGestiones&&get('playerTimeline')){const current=generation;void window.ClubGestiones.timeline(get('playerTimeline'),data,()=>current===generation);}
  get('playerSections').hidden=false;get('playerTabs').hidden=false;window.dispatchEvent(new CustomEvent('player:loaded',{detail:{id:data.player.id}}));
 }
 async function loadDossier(id,current){const data=await rpc('bm_pinto_player_dossier',{p_player_id:id});if(current!==generation)return;render(data);}
 async function resizePhoto(file){return new Promise((resolve,reject)=>{const url=URL.createObjectURL(file),img=new Image();img.onload=()=>{try{const scale=Math.min(1,512/Math.max(img.naturalWidth,img.naturalHeight)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);resolve(canvas.toDataURL('image/jpeg',.84).split(',')[1]);}catch(e){reject(e);}finally{URL.revokeObjectURL(url);}};img.onerror=()=>{URL.revokeObjectURL(url);reject(Error('Foto no válida'));};img.src=url;});}
 async function showSource(current,confirmEmail=null){
  const args=params.has('registration')?{p_registration_id:params.get('registration'),p_player_index:Number(params.get('index')||0)}:{p_history_row:Number(params.get('history'))};
  if(confirmEmail!==null)args.p_account_email=confirmEmail;
  const data=await rpc('bm_pinto_open_player_source',args);if(current!==generation)return;
  if(data.player_id){await loadDossier(data.player_id,current);return;}
  archive=data.archive;const personal=data.needs_personal_link===true||!minorBirth(archive.birth);get('familyAccountEmail').readOnly=!isClubAdmin;profileDetails({archive},archive.name,archive.birth,!personal);
  if(isClubAdmin&&args.p_history_row)editHistoryTools(get('playerData'),{p_player_id:null,p_history_row:args.p_history_row});
  if(isClubAdmin&&args.p_history_row)editPlayerTools(get('playerData'),{p_player_id:null,p_history_row:args.p_history_row},()=>showSource(generation));
  if(isClubAdmin&&args.p_history_row)void withdrawalTools(get('playerData'),{p_player_id:null,p_history_row:args.p_history_row});
  get('sourceLinkTitle').textContent=personal?'Vincular compras del jugador':'Revisar la relación familiar';
  get('sourceLinkHelp').textContent=personal?'Confirma el correo que utiliza el propio jugador para comprar. Sus pedidos se vincularán solo a su ficha, aunque comprase como invitado. No se creará ninguna cuenta ni se concederá acceso para iniciar sesión.':'La ficha del archivo aún no está asociada a una familia. Confirma el correo del responsable para reunir a sus hijos y sus pedidos.';
  get('sourceEmailLabel').textContent=personal?'Correo del jugador utilizado en la tienda':'Correo de la cuenta o del responsable';
  get('confirmFamilyLink').textContent=personal?'Confirmar correo y crear ficha del jugador':'Confirmar relación y crear ficha';
  get('playerStatus').textContent=personal?'Ficha de archivo: confirma el correo del propio jugador para vincular sus compras.':'Ficha de archivo: revisa la relación antes de agruparla con una familia.';get('familyAccountEmail').value=(personal?[archive.submittedEmail,archive.contactEmail]:[archive.contactEmail,archive.submittedEmail]).map(x=>typeof x==='string'?x.trim():'').find(x=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x))||'';get('sourceLink').hidden=false;
 }
 async function load(session){const account=session?.user?.id||null;if(lastAccount===account)return;lastAccount=account;const current=++generation;clear();get('playerStatus').textContent=account?'Consultando ficha…':'Inicia sesión con tu cuenta del club para consultar las fichas.';if(!account)return;
  try{const admin=await (auth.canManageClub?auth.canManageClub():auth.isAdmin());if(current!==generation)return;isClubAdmin=admin;const back=params.get('return');get('backToPlayers').href=['panel.html','mis-inscripciones.html','mi-club.html'].includes(back)?back:admin?'panel.html':'mis-inscripciones.html';
   if(back==='familia')get('backToPlayers').href='ficha-jugador.html?familia=1&return=mis-inscripciones.html';
   if(back==='datos-jugadores.html'&&admin)get('backToPlayers').href='/datos-jugadores'+(listContext?'?lista='+encodeURIComponent(listToken):'');
   if(params.has('player'))await loadDossier(params.get('player'),current);
   else if(params.has('registration')||params.has('history'))await showSource(current);
   else{
    const personal=params.get('familia')==='1';
    if(personal)title('Fichas de mi familia');
    const rows=await rpc(personal?'bm_pinto_my_players_259':'bm_pinto_family_players');
    if(current!==generation)return;
    get('familyRoster').hidden=false;
    get('familyRoster').querySelector('h2').textContent=personal?'Jugadores vinculados a mi cuenta':admin?'Fichas de jugadores':'Mis fichas';
    get('playerStatus').textContent=rows.length?'Selecciona una ficha para consultar sus datos, cuotas y pedidos.':'Todavía no hay fichas vinculadas. Se crean al confirmar la inscripción o al revisar el archivo.';for(const p of rows){const a=node('a',p.name+(p.category?' · '+p.category:''));a.href='ficha-jugador.html?player='+encodeURIComponent(p.id)+'&return='+encodeURIComponent(personal?'familia':admin?'panel.html':'mis-inscripciones.html');get('familyRosterEntries').append(a);}}
  }catch{if(current===generation){clear();get('playerStatus').textContent='No se pudo abrir la ficha. Revisa tu acceso y vuelve a intentarlo desde el listado.';}}
 }
 get('confirmFamilyLink').onclick=async()=>{const input=get('familyAccountEmail');if(!input.value||!input.reportValidity())return;const button=get('confirmFamilyLink');button.disabled=true;try{await showSource(generation,input.value.trim());}catch{get('playerStatus').textContent='No se pudo vincular la ficha. Revisa el correo, la fecha de nacimiento y los datos del archivo.';}finally{button.disabled=false;}};
 auth.subscribe(load);auth.getSession().then(load).catch(()=>load(null));
})();
