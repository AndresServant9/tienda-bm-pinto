(() => {
 'use strict';
 const auth=window.ClubAuth,get=id=>document.getElementById(id),form=get('accountProfileForm');
 let generation=0,account=undefined,profile=null,busy=false,dirty=false;
 const status=(id,text,kind='info')=>{get(id).textContent=text;get(id).dataset.kind=kind;};
 const rpc=(name,args={})=>auth.authorized('/rest/v1/rpc/'+name,args);
 function buttons(){get('accountProfileSave').disabled=busy;get('accountProfileReset').disabled=busy||!dirty;}
 function clear(){profile=null;dirty=false;form.reset();form.elements.identifier.disabled=false;form.elements.identifier.setCustomValidity('');form.elements.phone.setCustomValidity('');get('accountMembership').replaceChildren();get('accountProfileEmail').textContent='';get('accountIdentifierHelp').textContent='';get('accountIdentifierSupport').hidden=true;get('accountPageContent').hidden=true;status('accountSaveStatus','');buttons();}
 function display(data){
  if(data?.version!==196||typeof data.email!=='string'||!Number.isSafeInteger(data.revision)||!data.membership)throw Error('Datos incompletos');
  profile=data;form.elements.fullName.value=data.name;form.elements.phone.value=data.phone;
  const linked=data.membership.identifier_linked;form.elements.identifier.disabled=linked;form.elements.identifier.value=linked?(data.identifier_suffix?'•••••'+data.identifier_suffix:'DNI/NIE vinculado'):'';
  get('accountIdentifierHelp').textContent=linked?'Tu cuenta ya tiene un documento vinculado.':'Añade tu documento, incluida la letra, para comprobar tu condición de socio y vincular tus gestiones.';
  get('accountIdentifierSupport').hidden=!linked;get('accountProfileEmail').textContent=data.email;window.ClubMemberAccount.render(get('accountMembership'),data.membership);get('accountPageContent').hidden=false;dirty=false;buttons();
 }
 async function load(){const current=++generation;busy=true;buttons();status('accountPageStatus','Consultando tus datos…');
  try{const data=await rpc('bm_pinto_account_profile_196');if(current!==generation)return;display(data);status('accountPageStatus','');}
  catch{if(current===generation){clear();status('accountPageStatus','No se pudieron consultar tus datos. Recarga la página para reintentar.','error');}}
  finally{if(current===generation){busy=false;buttons();}}
 }
 function validIdentifier(value){const v=value.toUpperCase().replace(/[\s.-]/g,'');if(!/^(?:[0-9]{8}|[XYZ][0-9]{7})[A-Z]$/.test(v))return false;const digits=v.slice(0,8).replace(/^[XYZ]/,c=>String('XYZ'.indexOf(c)));return 'TRWAGMYFPDXBNJZSQVHLCKE'[Number(digits)%23]===v.at(-1);}
 form.addEventListener('input',()=>{form.elements.identifier.setCustomValidity('');form.elements.phone.setCustomValidity('');dirty=true;status('accountSaveStatus','');buttons();});
 form.onsubmit=async event=>{
  event.preventDefault();if(busy||!profile||!account)return;
  const phone=form.elements.phone,identifier=form.elements.identifier;
  if(!/^[+0-9 ()-]+$/.test(phone.value)||phone.value.replace(/\D/g,'').length<7||phone.value.replace(/\D/g,'').length>15)phone.setCustomValidity('Revisa el teléfono de contacto.');
  if(!identifier.disabled&&identifier.value.trim()&&!validIdentifier(identifier.value))identifier.setCustomValidity('DNI/NIE incorrecto. Revisa el número y la letra.');
  if(!form.reportValidity())return;
  const current=generation,owner=account;busy=true;buttons();status('accountSaveStatus','Guardando cambios…');
  try{
   const data=await rpc('bm_pinto_save_account_profile_196',{p_name:form.elements.fullName.value.trim(),p_phone:phone.value.trim(),p_identifier:identifier.disabled?null:identifier.value.trim()||null,p_expected:profile.revision});
   if(current!==generation||account!==owner)return;display(data);status('accountSaveStatus','Datos guardados.','success');
   // Actualiza el autocompletado de las otras pantallas sin reutilizar una sesión que ya se cerró.
   const session=auth.current();if(session?.user?.id===owner)try{await auth.acceptSession(session);}catch{}
  }catch(error){if(current===generation)status('accountSaveStatus',['PT409','PT422'].includes(error.code)?error.serverMessage:'No se pudo confirmar el guardado. Descarta los cambios y consulta los datos antes de reintentar.','error');}
  finally{if(current===generation){busy=false;buttons();}}
 };
 get('accountProfileReset').onclick=()=>{dirty=false;form.elements.identifier.setCustomValidity('');form.elements.phone.setCustomValidity('');status('accountSaveStatus','');load();};
 get('accountPageLogin').onclick=()=>window.ClubAccount.open();
 async function sessionChanged(session){const next=session?.user?.id||null;if(next===account)return;account=next;generation++;busy=false;clear();get('accountPageLogin').hidden=Boolean(next);status('accountPageStatus',next?'Consultando tus datos…':'Inicia sesión para consultar y modificar tus datos.');if(next)await load();}
 auth.subscribe(sessionChanged);auth.getSession().then(sessionChanged).catch(()=>status('accountPageStatus','No se pudo comprobar la sesión. Recarga para reintentar.','error'));
 window.addEventListener('beforeunload',event=>{if(dirty&&account){event.preventDefault();event.returnValue='';}});
})();
