/* Gestión independiente de la condición de socio, parentesco o compras. */
(() => {
 'use strict';
 const auth=window.ClubAuth,form=document.querySelector('#coachSearchForm');if(!form)return;
 const list=document.querySelector('#coachAccounts'),status=document.querySelector('#coachStatus'),count=document.querySelector('#coachCount');
 const previous=document.querySelector('#coachPrevious'),next=document.querySelector('#coachNext'),confirmation=document.querySelector('#coachConfirmation');
 const confirm=document.querySelector('#coachConfirm'),cancel=document.querySelector('#coachCancel'),searchButton=form.querySelector('button');
 let allowed=false,epoch=0,offset=0,total=0,pending=null,busy=false,userId=null,searchRevision=0;
 const pageSize=20;
 const node=(tag,text)=>{const el=document.createElement(tag);el.textContent=text;return el;};
 function message(text,error=false){status.textContent=text;status.dataset.kind=error?'error':'info';status.setAttribute('role',error?'alert':'status');}
 function controls(){searchButton.disabled=!allowed||busy;form.elements.query.disabled=!allowed||busy;form.elements.filter.disabled=!allowed||busy;previous.disabled=!allowed||busy||offset===0;next.disabled=!allowed||busy||offset+pageSize>=total;}
 function clearConfirmation(){pending=null;confirmation.hidden=true;confirm.disabled=false;}
 async function search(reset=false){
  if(!allowed||busy)return;
  if(reset)offset=0;
  const query=form.elements.query.value.trim(),filter=form.elements.filter.value;
  clearConfirmation();
  if(filter==='all'&&query.length<2){list.replaceChildren();count.textContent='';message('Escribe al menos dos caracteres del nombre o correo.');total=0;controls();form.elements.query.focus();return;}
  const version=++searchRevision,access=epoch;busy=true;controls();message('Buscando cuentas…');list.replaceChildren();count.textContent='';
  try{
   const data=await auth.authorized('/rest/v1/rpc/bm_pinto_admin_coach_accounts',{p_query:query,p_filter:filter,p_offset:offset,p_limit:pageSize});
   if(access!==epoch||version!==searchRevision)return;
   if(!data||!Array.isArray(data.rows)||!Number.isInteger(data.total))throw Error('Respuesta no válida. Vuelve a buscar.');
   total=data.total;
   for(const account of data.rows){
    const item=document.createElement('li');item.append(node('strong',account.name||account.email),node('p',account.email),node('p',account.coach?'Entrenador':account.verified?'Cuenta verificada':'Correo pendiente de verificar'));
    const button=node('button',account.coach?'Retirar rol de entrenador':'Dar rol de entrenador');button.type='button';button.className=account.coach?'secondary':'';button.disabled=!account.verified&&!account.coach;
    button.onclick=()=>{
     if(!allowed||busy)return;pending={...account,enabled:!account.coach};
     document.querySelector('#coachConfirmTitle').textContent=account.coach?'Retirar el rol de entrenador':'Conceder el rol de entrenador';
     document.querySelector('#coachConfirmAccount').textContent=(account.name||'Cuenta')+' · '+account.email;
     document.querySelector('#coachConfirmHelp').textContent=account.coach?'Se retirará únicamente su rol de entrenador. Sus compras, inscripciones y condición de socio se conservan.':'Este rol no concede administración general ni cambia sus compras, inscripciones o condición de socio.';
     confirmation.hidden=false;confirmation.scrollIntoView({block:'center',behavior:'smooth'});cancel.focus();
    };
    item.append(button);list.append(item);
   }
   count.textContent=total?`${offset+1}–${Math.min(offset+pageSize,total)} de ${total} cuentas`:'Sin resultados';
   message(data.rows.length?'':'No hay cuentas que coincidan. Comprueba el correo o el nombre.');
  }catch(error){if(access===epoch){total=0;message('No se pudo consultar la gestión de entrenadores. '+(error.message||'Inténtalo de nuevo.'),true);}}
  finally{if(access===epoch){busy=false;controls();}}
 }
 form.onsubmit=event=>{event.preventDefault();search(true);};
 document.querySelector('#showCoaches').onclick=()=>{if(busy)return;form.elements.filter.value='coaches';form.elements.query.value='';search(true);};
 previous.onclick=()=>{offset=Math.max(0,offset-pageSize);search();};next.onclick=()=>{offset+=pageSize;search();};
 cancel.onclick=()=>{clearConfirmation();form.elements.query.focus();};
 confirm.onclick=async()=>{
  if(!allowed||busy||!pending)return;
  const choice=pending,access=epoch;busy=true;confirm.disabled=true;cancel.disabled=true;controls();message('Guardando el rol…');
  try{
   const result=await auth.authorized('/rest/v1/rpc/bm_pinto_admin_set_coach',{p_user_id:choice.user_id,p_enabled:choice.enabled,p_expected:choice.role_version});
   if(access!==epoch)return;
   if(result?.user_id!==choice.user_id||result.coach!==choice.enabled)throw Error('No se pudo confirmar el cambio. Actualiza la búsqueda.');
   clearConfirmation();busy=false;await search();if(access===epoch)message(choice.enabled?'Rol de entrenador concedido.':'Rol de entrenador retirado.');
  }catch(error){if(access===epoch){clearConfirmation();list.replaceChildren();total=0;count.textContent='';message((error.message||'No se pudo confirmar el cambio.')+' Vuelve a buscar la cuenta antes de repetirlo.',true);}}
  finally{if(access===epoch){busy=false;cancel.disabled=false;controls();}}
 };
 async function sessionChanged(session){
  const id=session?.user.id||null;if(id&&id===userId&&allowed)return;
  userId=id;const version=++epoch;++searchRevision;allowed=false;busy=false;total=0;offset=0;list.replaceChildren();count.textContent='';clearConfirmation();cancel.disabled=false;controls();
  if(!session){message('Inicia sesión como administrador para gestionar entrenadores.');return;}
  const admin=await auth.isAdmin();if(version!==epoch)return;allowed=admin;controls();
  message(admin?'Busca una cuenta existente o consulta los entrenadores actuales.':'Solo un administrador puede gestionar entrenadores.',!admin);
 }
 auth.subscribe(sessionChanged);auth.getSession().then(sessionChanged).catch(()=>message('No se pudo comprobar la sesión.',true));
})();
