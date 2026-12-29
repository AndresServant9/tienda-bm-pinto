(() => {
 'use strict';
 const box=document.getElementById('familyInvites');
 const auth=window.ClubAuth;
 const management=box.dataset.scope==='club';
 let account, generation=0;
 const rpc=(name,args)=>auth.authorized('/rest/v1/rpc/bm_pinto_'+name+'_260',args);
 function add(parent,tag,text){
  const element=document.createElement(tag);
  element.textContent=text;parent.append(element);return element;
 }
 function button(parent,label,handler,secondary=false){
  const el=add(parent,'button',label);
  el.type='button';el.onclick=handler;
  if(secondary)el.className='secondary';
 }
 async function refresh(message=''){
  const current=++generation;
  box.hidden=true;box.replaceChildren();
  if(!account)return;
  try{
   if(management && !(await auth.canManageClub()))return;
   const rows=await rpc('invitations',{management});
   if(current!==generation)return;
   if(!management&&!rows.length&&!message)return;
   box.hidden=false;
   add(box,'h2',management?'Accesos familiares pendientes ('+rows.length+')':'Invitaciones familiares');
   const status=add(box,'p',message||(!rows.length?'No hay solicitudes pendientes.':''));
   status.setAttribute('role','status');
   if(management)button(box,'Actualizar solicitudes',()=>refresh(),true);
   for(const row of rows){
    const card=add(box,'article','');
    const expiry=new Date(row.expires).toLocaleDateString('es-ES',{timeZone:'Europe/Madrid'});
    const respond=async(action,question,result)=>{
     if(!window.confirm(question)||current!==generation)return;
     const controls=card.querySelectorAll('button');
     controls.forEach(b=>b.disabled=true);
     try{
      await rpc('answer_invitation',{invitation:row.id,decision:action});
      if(current===generation)await refresh(result);
     }catch{
      if(current===generation)status.textContent=management?'No se pudo completar. Actualiza la lista y revisa el correo y la familia antes de reintentar.':'No se pudo responder. Comprueba la cuenta y la vigencia de la invitación.';
     }finally{controls.forEach(b=>b.disabled=false);}
    };
    if(management){
     add(card,'h3',row.name+' · '+row.email);
     add(card,'p',row.family+' · '+(row.players||'Sin menores vinculados'));
     if(row.status==='waiting'){
      add(card,'p',row.mail==='queued'?'Correo pendiente de envío. Revisa el servicio de correo.':'Envío sin confirmar. Comprueba la entrega antes de reintentar.');
      if(row.retry)button(card,'Reintentar envío',()=>respond('retry','¿Has comprobado que no llegó el correo?','Envío solicitado.'));
      continue;
     }
     add(card,'p','Invitación aceptada. Comprueba la identidad y la relación con todos los menores.');
     button(card,'Autorizar cuenta familiar',()=>respond('approve','¿Autorizas a '+row.email+' a consultar las fichas y cuotas de todos estos menores y los pedidos familiares?','Cuenta familiar autorizada.'));
     button(card,'Rechazar',()=>respond('reject','¿Rechazar esta solicitud sin conceder acceso?','Solicitud rechazada.'),true);
    }else if(row.status==='review'){
     add(card,'p','Has aceptado la invitación. El club revisará la relación antes de darte acceso.');
    }else{
     add(card,'h3','Invitación del '+new Date(row.created).toLocaleDateString('es-ES',{timeZone:'Europe/Madrid'}));
     add(card,'p','Te han indicado como responsable en una inscripción. Acepta solo si reconoces la solicitud. Si tienes dudas, consulta al club. Disponible hasta el '+expiry+'.');
     add(card,'p','Si el club lo aprueba, compartirás con la familia las fichas de sus menores, las cuotas y los pedidos familiares, incluidos los tuyos.');
     button(card,'Aceptar invitación',()=>respond('accept','¿Confirmas que eres responsable y deseas solicitar acceso familiar?','Solicitud enviada al club.'));
     button(card,'Rechazar',()=>respond('decline','¿Rechazar la invitación?','Invitación rechazada.'),true);
    }
   }
  }catch{
   if(current!==generation)return;
   box.hidden=false;add(box,'p','No se han podido consultar los accesos familiares.');
   button(box,'Reintentar',()=>refresh());
  }
 }
 function update(session){
  const next=session?.user?.id||null;
  if(next===account)return;
  account=next;void refresh();
 }
 auth.subscribe(update);
 auth.getSession().then(update).catch(()=>update(null));
 document.getElementById('hubRefresh')?.addEventListener('click',()=>refresh());
})();
