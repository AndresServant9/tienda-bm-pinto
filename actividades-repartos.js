/* Reparto inicial: solo inscripciones de la aplicación para la temporada elegida. */
(() => {
 'use strict';const auth=window.ClubAuth,node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;},money=c=>new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'}).format(c/100);
 const d=node('dialog',null,'activity-dialog');d.id='activityDistribution';
 d.innerHTML=`<div class="activity-heading"><h2>Reparto inicial en bloque</h2><button type="button" class="secondary" data-close>Volver a la actividad</button></div>
 <p data-title></p><p class="activity-hint">Solo se incluyen las inscripciones hechas en la aplicación para esta temporada. Los hermanos se agrupan por su familia vinculada.</p>
 <form data-form><div class="activity-fields"><label>Repartir<select name="basis"><option value="family">Por familia · una asignación entre hermanos</option><option value="player">Por jugador · una asignación por cada hijo</option></select></label>
 <label>Equipo<select name="team"><option value="">Todos los equipos</option></select></label><label>Unidades por destinatario<input type="number" name="quantity" min="1" max="1000" required></label>
 <label>Qué quieres hacer<select name="action"><option value="prepare">Dejar preparado · sin generar deuda</option><option value="deliver">Registrar que ya se ha entregado</option></select></label></div><button>Calcular reparto</button></form>
 <p data-status class="activity-status" role="status"></p><section data-results hidden><div class="activity-heading"><h3>Revisar destinatarios</h3><button type="button" class="secondary" data-new hidden>Nuevo reparto</button></div>
 <label>Buscar en esta lista<input type="search" data-search placeholder="Jugador o familia"></label><div class="activity-buttons"><button type="button" class="secondary" data-all>Seleccionar todos</button><button type="button" class="secondary" data-none>Quitar selección</button></div>
 <div data-targets class="activity-distribution-targets"></div><p data-summary class="activity-hint" aria-live="polite"></p><button type="button" data-confirm>Confirmar reparto</button></section><div data-history></div>`;
 document.body.append(d);const get=s=>d.querySelector(s),form=get('[data-form]');let activity=null,onSaved=null,preview=null,selected=new Set(),version=0,attempt=null,actor=auth.current()?.user?.id;
 const status=(text,error=false)=>{get('[data-status]').textContent=text;get('[data-status]').classList.toggle('error',error);};
 async function rpc(name,args){const owner=auth.current()?.user?.id;const result=await auth.authorized('/rest/v1/rpc/bm_pinto_activity_distribution_'+name+'_201',args);if(!owner||owner!==auth.current()?.user?.id)throw Error('La cuenta ha cambiado.');return result;}
 const error=e=>e.serverMessage||e.message||'No se pudo completar el reparto.';
 function summary(){if(!preview)return;const rows=preview.targets.filter(t=>selected.has(t.key)),ids=new Set(rows.flatMap(t=>t.player_ids)),accounts=new Set(rows.map(t=>t.scope)),units=rows.reduce((n,t)=>n+t.quantity,0),deliver=preview.batch_id||form.elements.action.value==='deliver';
  get('[data-summary]').textContent=`${ids.size} ${ids.size===1?'jugador':'jugadores'} · ${accounts.size} ${accounts.size===1?'cuenta':'cuentas'} · ${units} unidades · ${money(units*preview.price_cents)}. `+(deliver?'Se registrará la entrega física y se actualizará el importe de cada familia.':'Quedará pendiente de entrega. Todavía no se generará deuda.');
  get('[data-confirm]').textContent=deliver?'Confirmar entrega de '+units+' unidades':'Preparar '+units+' unidades';get('[data-confirm]').disabled=!rows.length;
 }
 function renderTargets(){const host=get('[data-targets]'),query=get('[data-search]').value.trim().toLocaleLowerCase();host.replaceChildren();let visible=0;
  for(const t of preview.targets){const names=t.people.map(p=>p.name).join(', ');if(query&&!(t.label+' '+names).toLocaleLowerCase().includes(query))continue;visible++;const label=node('label',null,'activity-distribution-choice'),check=node('input');check.type='checkbox';check.checked=selected.has(t.key);check.disabled=!t.eligible;check.addEventListener('change',()=>{check.checked?selected.add(t.key):selected.delete(t.key);attempt=null;summary();});
   const text=node('span');text.append(node('strong',preview.basis==='player'?names:t.label),node('small',preview.basis==='family'?names:t.label));if(!t.eligible){label.classList.add('unavailable');text.append(node('small',t.reason));}label.append(check,text,node('span',t.quantity+' ud. · '+money(t.quantity*preview.price_cents),'activity-distribution-price'));host.append(label);
  }if(!visible)host.append(node('p','No hay destinatarios con esta búsqueda.'));summary();
 }
 function history(){const host=get('[data-history]');host.replaceChildren();if(!preview.batches.length)return;const list=node('details');list.append(node('summary','Repartos anteriores ('+preview.batches.length+')'));
  for(const b of preview.batches){const row=node('div',null,'activity-row');row.append(node('strong',(b.basis==='family'?'Por familia':'Por jugador')+' · '+new Date(b.created_at).toLocaleDateString('es-ES')),node('p',b.delivered_units+' unidades entregadas · '+b.pending_units+' pendientes'));
   if(b.pending_units){const btn=node('button','Revisar y confirmar entregas','secondary');btn.type='button';btn.addEventListener('click',()=>review(b.id));row.append(btn);}list.append(row);
  }host.append(list);
 }
 async function review(batch=null){if(!activity)return;const v=++version,owner=actor;status('Calculando destinatarios…');get('[data-confirm]').disabled=true;
  try{const p=await rpc('preview',{p_activity_id:activity.id,p_basis:form.elements.basis.value,p_team:form.elements.team.value,p_quantity:Number(form.elements.quantity.value),p_batch_id:batch});if(v!==version||owner!==actor)return;preview=p;attempt=null;selected=new Set(p.targets.filter(t=>t.eligible).map(t=>t.key));
   const oldTeam=form.elements.team.value;form.elements.team.replaceChildren(new Option('Todos los equipos',''),...p.teams.map(t=>new Option(t.name,t.key)));form.elements.team.value=oldTeam;
   form.hidden=!!p.batch_id;get('[data-new]').hidden=!p.batch_id;get('[data-results]').hidden=false;get('[data-search]').value='';renderTargets();history();
   const skipped=p.targets.filter(t=>!t.eligible).length;status(!p.targets.length?'Todavía no hay inscripciones de la aplicación para esta temporada y estos equipos.':skipped?`${skipped} destinatarios excluidos: ya tienen reparto o necesitan revisión individual.`:'Revisa la lista y los totales antes de confirmar.');
  }catch(e){if(v===version&&owner===actor)status(error(e),true);}
 }
 form.addEventListener('submit',e=>{e.preventDefault();review();});form.addEventListener('input',()=>{if(!preview)return;preview=null;attempt=null;version++;get('[data-results]').hidden=true;status('Pulsa «Calcular reparto» para actualizar la lista.');});form.elements.action.addEventListener('change',summary);
 get('[data-search]').addEventListener('input',()=>preview&&renderTargets());get('[data-all]').addEventListener('click',()=>{selected=new Set(preview.targets.filter(t=>t.eligible).map(t=>t.key));attempt=null;renderTargets();});get('[data-none]').addEventListener('click',()=>{selected.clear();attempt=null;renderTargets();});get('[data-new]').addEventListener('click',()=>{form.hidden=false;review();});
 get('[data-close]').addEventListener('click',()=>d.close());d.addEventListener('close',()=>{version++;activity=null;preview=null;selected.clear();get('[data-targets]').replaceChildren();get('[data-history]').replaceChildren();status('');});
 get('[data-confirm]').addEventListener('click',async()=>{if(!preview||!selected.size)return;const btn=get('[data-confirm]');btn.disabled=true;const callback=onSaved;
  const data={p_activity_id:activity.id,p_basis:preview.basis,p_team:preview.team,p_quantity:preview.quantity,p_action:preview.batch_id?'deliver':form.elements.action.value,p_targets:[...selected].sort(),p_digest:preview.digest,p_batch_id:preview.batch_id};const signature=JSON.stringify(data);if(attempt?.signature!==signature)attempt={signature,key:crypto.randomUUID()};
  try{const result=await rpc('apply',{...data,p_key:attempt.key});d.close();await callback?.(result);}catch(e){status(error(e),true);btn.disabled=false;}
 });
 auth.subscribe(()=>{const next=auth.current()?.user?.id;if(next!==actor){actor=next;if(d.open)d.close();}});
 window.ClubActivityDistributions={open:async(a,refresh)=>{actor=auth.current()?.user?.id;activity=a;onSaved=refresh;preview=null;attempt=null;form.reset();form.hidden=false;form.elements.quantity.value=a.default_quantity||10;form.elements.team.replaceChildren(new Option('Todos los equipos',''));get('[data-title]').textContent=a.title+' · '+a.season;get('[data-results]').hidden=true;get('[data-history]').replaceChildren();d.showModal();await review();}};
})();
