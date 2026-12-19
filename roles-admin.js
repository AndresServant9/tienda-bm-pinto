/* Asignación reservada a administradores; los permisos se verifican en cada operación del servidor. */
(() => {
 'use strict';
 const auth=window.ClubAuth,$=id=>document.getElementById(id),form=$('coachSearchForm');if(!form)return;
 const roles=[['coach','Entrenador','Área de entrenadores, equipos, asistencia y partidos.'],['management','Gestión','Datos de jugadores, inscripciones y pagos, socios y carnés, actividades y temporadas. Sin pedidos ajenos ni gestión de roles.'],['store','Tienda','Gestión de pedidos y justificantes de la tienda. Sin datos generales de jugadores ni gestión del club.']];
 const node=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;},rpc=(name,body)=>auth.authorized('/rest/v1/rpc/bm_pinto_'+name+'_204',body);
 let allowed=false,epoch=0,offset=0,total=0,pending=null,busy=false,user=null;
 const message=(text,error=false)=>{const status=$('coachStatus');status.textContent=text;status.dataset.kind=error?'error':'info';status.setAttribute('role',error?'alert':'status');};
 const assignments=node('details'),heading=node('summary','Entrenadores por equipo y temporada'),body=node('div');
 assignments.className='coachAssignments';assignments.append(heading,body);form.before(assignments);
 let request=0,changing=false;
 assignments.ontoggle=()=>{if(assignments.open&&allowed&&!body.childElementCount)loadAssignments()};
 async function loadAssignments(year=null,index=0,change={}){
  if(!allowed||changing)return;
  const token=++request,access=epoch;changing=true;
  body.replaceChildren(node('p',change.p_add?'Guardando…':'Consultando equipos…'));
  try{
   const data=await auth.authorized('/rest/v1/rpc/bm_pinto_assignments_'+(change.p_add?'228':'227'),{p_season:year,...change});
   if(access!==epoch||token!==request)return;
   body.replaceChildren();
   const filters=node('div');filters.className='inline-fields';body.append(filters);
   function select(parent,title,items,chosen){
    const label=node('label',title),s=node('select');
    for(const [id,text] of items){const option=node('option',text);option.value=id;s.append(option)}
    if(chosen!=null)s.value=chosen;label.append(s);parent.append(label);return s
   }
   const season=select(filters,'Temporada',data.years.map(y=>[y,y+'/'+(y+1)]),data.year);
   season.onchange=()=>loadAssignments(+season.value);
   if(!data.teams.length){body.append(node('p','Sin equipos registrados esta temporada.'));return}
   const groups=[];
   for(const t of data.teams){
    const paired=/ · [AB]$/.test(t.label);
    const group=paired&&groups.find(g=>g.k===t.k&&g.paired);
    if(group){group.ids.push(t.fid);group.label=group.label.replace(/ · [AB]$/,' · A y B')}
    else groups.push({...t,paired,ids:[t.fid]})
   }
   const team=select(filters,'Equipo',groups.map((t,i)=>[i,t.label.replace(/ · Equipo$/,'')]),Math.min(index,groups.length-1));
   const section=node('div');body.append(section);
   let dirty=false,current=+team.value;
   const discard=()=>!dirty||window.confirm('¿Descartar los cambios sin guardar?');
   season.onchange=()=>{if(discard())loadAssignments(+season.value);else season.value=data.year};
   function render(saved=false){
    dirty=false;current=+team.value;
    const t=groups[current],grid=node('div'),count=node('strong'),save=node('button','Guardar asignaciones'),bar=node('div');
    grid.className='coachGrid';bar.className='coachSave';save.type='button';
    const rows=[];
    section.replaceChildren(node('p',t.ids.length>1?'Cada selección se aplica al A y al B. Los partidos y los informes siguen separados.':'Marca los entrenadores de este equipo y desmarca a quienes quieras retirar.'),grid,bar);
    function refresh(){
     const changed=rows.filter(r=>!r.box.indeterminate&&(r.partial||r.box.checked!==r.initial));
     dirty=changed.length>0;save.disabled=!dirty;
     count.textContent=(saved&&!dirty?'Guardado · ':'')+rows.filter(r=>r.box.checked).length+' seleccionados'+(dirty?' · '+changed.length+' cambios pendientes':'');
     return changed
    }
    for(const c of data.coaches){
     const n=t.ids.filter(id=>c.assigned.some(a=>a.k===t.k&&a.fid===id)).length;
     if(!c.active&&!n)continue;
     const label=node('label'),box=node('input'),text=node('span');
     box.type='checkbox';box.checked=n===t.ids.length;box.indeterminate=n>0&&!box.checked;
     text.append(node('strong',c.name||c.email));
     if(c.name&&c.name!==c.email)text.append(node('small',c.email));
     if(!c.active)text.append(node('small','Sin rol activo'));
     const hint=node('small',box.indeterminate?'Asignación parcial · pulsa para incluir ambos':'');
     text.append(hint);label.append(box,text);grid.append(label);
     rows.push({c,box,initial:box.checked,partial:box.indeterminate});
     box.onchange=()=>{if(!c.active)box.checked=false;hint.textContent='';saved=false;refresh()}
    }
    if(!rows.length)grid.append(node('p','Concede el rol de entrenador a una cuenta para poder asignarla.'));
    count.setAttribute('role','status');bar.append(count,save);refresh();
    save.onclick=()=>{
     const changed=refresh(),remove=changed.filter(r=>!r.box.checked);
     if(!dirty||remove.length&&!window.confirm('¿Retirar de '+t.label+' a '+remove.map(r=>r.c.email).join(', ')+'?'))return;
     loadAssignments(data.year,current,{p_team:t.k,p_fid:t.fid,p_add:changed.filter(r=>r.box.checked).map(r=>r.c.id),p_remove:remove.map(r=>r.c.id)})
    }
   }
   team.onchange=()=>{if(discard())render();else team.value=current};render(!!change.p_add);
  }catch(e){if(token===request){const retry=node('button','Reintentar');retry.type='button';retry.onclick=()=>loadAssignments(year,index);body.replaceChildren(node('p','No se pudo confirmar la asignación. Actualiza la lista.'),retry)}}
  finally{if(token===request)changing=false}
 }

 function controls(){for(const n of form.elements)n.disabled=!allowed||busy;for(const n of $('roleSelection').querySelectorAll('input'))n.disabled=!allowed||busy||(!pending?.verified&&!pending?.[n.value]);$('showCoaches').disabled=!allowed||busy;$('coachPrevious').disabled=!allowed||busy||offset===0;$('coachNext').disabled=!allowed||busy||offset+20>=total;$('coachConfirm').disabled=!allowed||busy;$('coachCancel').disabled=busy;}
 function close(){pending=null;$('coachConfirmation').hidden=true;$('roleSelection').replaceChildren(node('legend','Roles complementarios'));}
 function choose(account){if(!allowed||busy)return;pending=account;$('coachConfirmAccount').textContent=account.name+' · '+account.email;$('coachConfirmHelp').textContent=account.admin?'Esta cuenta ya es administradora y conserva acceso completo. Aquí se gestionan solo sus roles complementarios.':'Selecciona los permisos que necesita. Sus compras, inscripciones y condición de socio se conservan.';const group=$('roleSelection');group.replaceChildren(node('legend','Roles complementarios'));
  for(const [key,label,help]of roles){const line=node('label');line.className='role-option';const input=node('input');input.type='checkbox';input.value=key;input.checked=account[key]===true;input.disabled=!account.verified&&!input.checked;const text=node('span');text.append(node('strong',label),node('small',help));line.append(input,text);group.append(line);}
  $('coachConfirmation').hidden=false;$('coachConfirmation').scrollIntoView({block:'center',behavior:'smooth'});$('coachCancel').focus();
 }
 async function search(reset=false){if(!allowed||busy)return;if(reset)offset=0;close();const query=form.elements.query.value.trim(),filter=form.elements.filter.value;if(filter==='all'&&query.length<2){$('coachAccounts').replaceChildren();total=0;$('coachCount').textContent='';message('Escribe al menos dos caracteres del nombre o correo.');controls();return;}
  const current=epoch;busy=true;controls();$('coachAccounts').replaceChildren();message('Consultando cuentas…');
  try{const data=await rpc('admin_role_accounts',{p_query:query,p_filter:filter,p_offset:offset,p_limit:20});if(current!==epoch)return;if(!Number.isInteger(data.total)||!Array.isArray(data.rows))throw Error('Respuesta incompleta.');total=data.total;
   for(const account of data.rows){const item=node('li'),badges=node('div');badges.className='role-badges';item.append(node('strong',account.name),node('p',account.email));for(const [key,label]of [['admin','Administrador'],...roles])if(account[key])badges.append(node('span',label));if(!badges.children.length)badges.append(node('span','Usuario'));item.append(badges);if(!account.verified)item.append(node('p','Correo pendiente de verificar. Solo se pueden retirar roles existentes.'));const button=node('button','Cambiar roles');button.type='button';button.disabled=!account.verified&&!roles.some(([key])=>account[key]);button.onclick=()=>choose(account);item.append(button);$('coachAccounts').append(item);}
   $('coachCount').textContent=total?`${offset+1}–${Math.min(offset+20,total)} de ${total} cuentas`:'Sin resultados';message(data.rows.length?'':'No hay cuentas que coincidan.');
  }catch(error){if(current===epoch){total=0;$('coachCount').textContent='';message(error.serverMessage||'No se pudieron consultar las cuentas.',true);}}
  finally{if(current===epoch){busy=false;controls();}}
 }
 form.onsubmit=e=>{e.preventDefault();search(true);};$('showCoaches').onclick=()=>{form.elements.query.value='';form.elements.filter.value='staff';search(true);};$('coachPrevious').onclick=()=>{offset=Math.max(0,offset-20);search();};$('coachNext').onclick=()=>{offset+=20;search();};$('coachCancel').onclick=close;
 $('coachConfirm').onclick=async()=>{if(!pending||!allowed||busy)return;const account=pending,current=epoch,selected=[...$('roleSelection').querySelectorAll('input:checked')].map(n=>n.value);busy=true;controls();message('Guardando roles…');
  try{const result=await rpc('admin_set_roles',{p_user_id:account.user_id,p_roles:selected,p_expected:account.revision});if(current!==epoch)return;if(result.user_id!==account.user_id||roles.some(([key])=>result.roles?.[key]!==selected.includes(key)))throw Error('Respuesta incompleta.');close();busy=false;assignments.open=false;body.replaceChildren();await search();if(current===epoch)message('Roles actualizados. La cuenta conservará sus gestiones personales.');}
  catch(error){if(current===epoch){close();$('coachAccounts').replaceChildren();total=0;$('coachCount').textContent='';message(error.serverMessage||'No se pudo confirmar el cambio. Busca de nuevo la cuenta antes de reintentarlo.',true);}}
  finally{if(current===epoch){busy=false;controls();}}
 };
 async function sessionChanged(session){const id=session?.user?.id||null;if(id===user&&allowed)return;user=id;const current=++epoch;request++;changing=false;assignments.open=false;body.replaceChildren();allowed=false;busy=false;total=0;offset=0;close();$('coachAccounts').replaceChildren();$('coachCount').textContent='';controls();if(!id){message('Inicia sesión como administrador para gestionar roles.');return;}try{const admin=await auth.isAdmin();if(current!==epoch)return;allowed=admin;controls();message(admin?'Busca una cuenta o consulta las cuentas con roles.':'Solo un administrador puede gestionar roles.',!admin);}catch{if(current===epoch)message('No se pudieron comprobar los permisos.',true);}}
 auth.subscribe(sessionChanged);auth.getSession().then(sessionChanged).catch(()=>message('No se pudo comprobar la sesión.',true));
})();
