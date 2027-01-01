(()=>{
'use strict';
const id=s=>document.getElementById(s), root=id('pagos271');
if(!root)return;
const mode=root.dataset.mode, auth=window.ClubAuth, rpc=(op,data={})=>auth.authorized('/rest/v1/rpc/bm_pinto_pagos_271',{op,data});
const el=(tag,text='',cls='')=>{const x=document.createElement(tag);x.textContent=text;x.className=cls;return x};
const group=(cls,...kids)=>{const x=el('div','',cls);x.append(...kids);return x};
const row=(...kids)=>group('row271',...kids),box=(...kids)=>group('box',...kids);
const money=n=>(n/100).toLocaleString('es-ES',{style:'currency',currency:'EUR'}),date=d=>d?new Date(d).toLocaleDateString('es-ES',{timeZone:'Europe/Madrid'}):'Sin vencimiento';
const sum=lines=>lines.reduce((n,x)=>n+x.cents,0),ref=n=>'P-'+String(n).padStart(5,'0');
const link=(text,url)=>{const x=el('a',text,'go');x.href=url;return x};
const field=(name,input)=>{const l=el('label',name);l.append(input);return l};
const number=(n,max)=>{const x=el('input');x.type='number';x.min='0';x.step='0.01';if(max!=null)x.max=String(max/100);x.value=(n/100).toFixed(2);return x};
const cents=x=>x.validity.valid&&Number.isFinite(x.valueAsNumber)?Math.round(x.valueAsNumber*100):NaN;
let legacy=[],version=0,user=null,state,tab=location.hash==='#historial'?2:location.hash==='#inscripciones'||location.hash==='#membershipRequests'?1:0;
const preselect=new URLSearchParams(location.search).get('pago');
const names=['Pagos pendientes','Inscripciones','Historial de pagos'];
function action(text,fn,primary=false){
 const b=el('button',text,primary?'main271':'');b.type='button';
 b.onclick=async()=>{if(b.disabled)return;const v=version;b.disabled=true;
 try{await fn(v)}catch(e){if(v===version){
 let msg=b.parentNode?.querySelector('.error271');
 if(!msg){msg=el('div','','error271 hint');msg.setAttribute('role','alert');b.after(msg)}
 msg.textContent=e.code==='23505'?'No se ha podido guardar el pago. Actualiza el historial antes de volver a intentarlo.':e.code==='P0001'?e.serverMessage:e.code==='P0002'?'Cuenta o pago no encontrado.':e.message||'Actualiza el estado y vuelve a intentarlo.';
 }}finally{b.disabled=false}};
 return b
}
function details(label,...kids){const x=el('details');x.append(el('summary',label),...kids);return x}
function breakdown(lines){return group('breakdown271',...lines.map(x=>row(el('span',x.label),el('b',money(x.cents)))))}
function distribute(dues,value){
 const out=[];
 for(const d of dues){
 const c=Math.min(value,d.cents);
 if(!c)break;
 if(!d.partial&&c!==d.cents)break;
 out.push({key:d.k,cents:c});value-=c;
 }
 return {out,left:value}
}
function selectDebts(dues,who){
 const cash=!!who,total=sum(dues);
 if(!dues.length)return box(el('h3','No hay pagos pendientes.'));
 const balance=group('metric',el('span','Total pendiente'),el('strong',money(total)),el('span','Próximo vencimiento · '+date(dues[0].due)));
 const area=box(el('h2','¿Qué quieres pagar?'));
 const auto=number(0,total);auto.className='mini';auto.value='';auto.placeholder='Opcional';
 const msg=el('div');msg.setAttribute('role','status');
 const controls=[],selected=el('strong'),remaining=el('small');
 function pick(){return controls.filter(c=>c.on.checked).map(c=>({key:c.d.k,cents:cents(c.x)}))}
 function update(sync=true){
 const list=pick(),n=sum(list),ok=list.length>0&&list.every(t=>t.cents>0);
 if(sync)auto.value=ok?(n/100).toFixed(2):'';
 const target=auto.value===''&&!auto.validity.badInput?0:cents(auto);
 const invalid=!Number.isFinite(target);
 const pending=target>0&&(!ok||target!==n);
 const split=pending?distribute(dues,target):null;
 const blocked=invalid||pending;
 selected.textContent=ok?'Seleccionado · '+money(n):'Sin reparto válido';
 let warning='';
 if(invalid)warning='Introduce un importe entre 0 y '+money(total)+' con un máximo de dos decimales.';
 else if(split?.left)warning='Quedarían '+money(split.left)+' sin repartir. El siguiente pago exige el importe completo. Ajusta la cantidad o reparte a mano.';
 else if(pending)warning='Falta repartir '+money(target)+'. Repartir por vencimiento sustituirá la selección actual.';
 else if(list.length&&!ok)warning='Revisa cada importe marcado. Debe ser mayor que cero y no superar el saldo de esa línea.';
 msg.textContent=warning;msg.hidden=!warning;msg.className='hint';
 remaining.textContent=warning||(ok?'Tras la validación quedarán '+money(total-n)+' pendientes.':'Selecciona una deuda o indica cuánto quieres repartir.');
 remaining.className=warning?'hint':'';
 apply.hidden=!pending||!!split.left;
 apply.textContent=pending?'Repartir '+money(target)+' por vencimiento':'';
 distributeButton.disabled=!(target>0)||!!split?.left;
 next.disabled=!ok||blocked;
 next.hidden=!apply.hidden;
 }
 function assign(list){
 for(const {on,x,d} of controls){const line=list.find(t=>t.key===d.k);on.checked=!!line;x.disabled=!line||!d.partial;x.value=((line?.cents??d.cents)/100).toFixed(2)}
 update()
 }
 auto.oninput=()=>update(false);
 function distributeNow(){
 const n=cents(auto);if(!(n>0))return;
 const {out,left}=distribute(dues,n);
 if(!left)assign(out);
 }
 const distributeButton=action('Repartir por vencimiento',distributeNow);
 const apply=action('Aplicar reparto',distributeNow,true);
 area.append(row(field('Importe a repartir (€)',auto),distributeButton),msg);
 for(const d of dues){
 const on=el('input');on.type='checkbox';
 const x=number(d.cents,d.cents);x.min='0.01';x.disabled=true;x.setAttribute('aria-label','Importe de '+d.label);
 const l=group('pick',on,group('',el('span',d.label),el('small',date(d.due)+' · '+money(d.cents)+(d.partial?'':' · Pago completo'))));
 const label=el('label');label.append(l);
 const right=field('Abonar (€)',x);right.className='mini';
 area.append(group('debt',label,right));controls.push({on,x,d});
 on.onchange=()=>{auto.value='';x.disabled=!on.checked||!d.partial;if(!on.checked)x.value=(d.cents/100).toFixed(2);update()};
 x.oninput=()=>{auto.value='';update()};
 }
 const next=action(cash?'Registrar efectivo':'Continuar con el pago',async v=>{
 const lines=pick();if(lines.some(x=>!(x.cents>0))||!lines.length)return;
 if(cash&&!confirm('¿Confirmas que el club ha recibido '+money(sum(lines))+' en efectivo?'))return;
 const result=await rpc(cash?'cash':'draft',{lines,who});
 if(version!==v)return;
 if(cash){await reload('Cobro en efectivo registrado.');return}
 const items=lines.map(t=>({...t,label:dues.find(d=>d.k===t.key).label}));
 const receipt=el('input');receipt.type='file';receipt.accept='.pdf,.jpg,.jpeg,.png';
 const bank=el('div');
 const people=[...new Set(items.map(l=>l.label.split(' · ').at(-1)).filter(n=>!n.includes('@')))];
 const concept=('PAGO '+ref(result.id)+' '+people.join(' + ')).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().slice(0,140);
 window.ClubTransfers.render(bank,concept);
 const send=action('Enviar justificante',async current=>{
 if(!receipt.files[0])throw Error('Selecciona el justificante de la transferencia.');
 const file=await window.ClubReceipts.read(receipt.files[0]);
 if(current!==version)return;
 await rpc('submit',{id:result.id,file});
 if(current===version){tab=2;await reload('Pago '+ref(result.id)+' en revisión. No vuelvas a transferir este importe.')}
 },true);
 const review=box(el('h2','Una transferencia · '+money(sum(items))),breakdown(items),bank,field('Justificante único · PDF, JPG o PNG',receipt),row(action('Volver a editar',()=>{review.replaceWith(area);balance.hidden=false}),send));
 area.replaceWith(review);balance.hidden=true;review.scrollIntoView?.({block:'start'})
 },true);
 remaining.setAttribute('aria-live','polite');
 area.append(group('foot271',row(selected,action('Seleccionar todo',()=>assign(dues.map(d=>({key:d.k,cents:d.cents}))))),remaining,apply,next));
 assign(dues.filter(d=>d.k===preselect).map(d=>({key:d.k,cents:d.cents})));
 return group('',balance,area)
}
function adjustment(p){
 const reason=el('textarea'),controls=[],difference=el('b'),form=group('foot271');
 reason.maxLength=500;
 const original=sum(p.lines);
 form.append(el('p','Indica cuánto debe quedar aplicado a cada concepto. Una reversión deshace el registro completo. Registra una devolución solo si ya entregaste el dinero. Esta pantalla no mueve dinero en el banco.','hint'));
 for(const l of p.original){
  const before=p.lines.find(x=>x.key===l.key)?.cents||0;
  const x=number(before);controls.push({l,x,before});
  form.append(field(l.label+' · saldo pagado tras el cambio (€)',x));
 }
 const read=()=>controls.map(({l,x})=>({key:l.key,cents:cents(x)})).filter(l=>l.cents!==0);
 const submit=op=>async v=>{
  if(!reason.value.trim())throw Error('Indica el motivo del cambio.');
  const lines=op==='reverse'?[]:read(),received=sum(lines);
  const title=op==='reverse'?'Revertir '+money(original):op==='refund'?'Registrar la devolución de '+money(original-received):'Corregir el reparto y dejar '+money(received)+' aplicados';
  if(!confirm('¿'+title+' en '+ref(p.id)+'? Se recalcularán los saldos.'))return;
  await rpc(op,{id:p.id,revision:p.revision,received,lines,reason:reason.value});
  if(v===version)await reload(ref(p.id)+' · Cambio registrado. Saldos actualizados.');
 };
 const correct=action('Guardar corrección',submit('correct'),true);
 const refund=action('Registrar devolución',submit('refund'));
 const reverse=action('Revertir pago',submit('reverse'));
 function refresh(){
  const n=sum(read()),valid=Number.isSafeInteger(n);
  correct.disabled=!valid||n<=0||!controls.some(({x,before})=>cents(x)!==before);
  refund.disabled=!valid||n>=original||controls.some(({x,before})=>cents(x)>before);
  difference.textContent=!valid?'Revisa los importes':'Aplicado antes · '+money(original)+' · Después · '+money(n)+(n<original?' · Diferencia · '+money(original-n):'');
 }
 form.append(difference,field('Comentario del club para la familia (obligatorio)',reason),row(correct,refund),reverse);
 form.oninput=refresh;refresh();
 return details('Corregir, devolver o revertir',form);
}
function clubComment(text,previous=false){
 const note=el('p','','club-comment271');
 note.append(el('strong',previous?'Comentario anterior del club':'Comentario del club'),el('span',text));
 return note;
}
function changes(p){
 const list=details('Historial de cambios ('+p.changes.length+')');
 for(const [index,c] of p.changes.entries()){
  const name={correct:'Corrección',refund:'Devolución registrada',reverse:'Reversión'}[c.operation];
  const entry=group('change271',el('strong',name+' · '+new Date(c.date).toLocaleString('es-ES')));
  if(c.staff)entry.append(el('small',c.staff));
  if(c.reason&&(index>0||c.reason!==p.reason))entry.append(clubComment(c.reason));
  entry.append(el('small',['Antes · '+money(sum(c.before)),c.previousStaff,c.previousDate&&new Date(c.previousDate).toLocaleString('es-ES')].filter(Boolean).join(' · ')));
  if(c.previousReason&&c.previousReason!==p.changes[index+1]?.reason)entry.append(clubComment(c.previousReason,true));
  if(c.after.length||index>0)entry.append(breakdown(c.before));
  if(c.after.length)entry.append(el('small','Después · '+money(sum(c.after))),breakdown(c.after));
  list.append(entry);
 }
 return list;
}
function payment(p,staff){
 const status={review:'En revisión',confirmed:'Confirmado',rejected:'Rechazado',reversed:p.changes?.[0]?.operation==='refund'?'Devuelto íntegramente':'Confirmación anulada'}[p.status];
 const card=box(row(el('b',ref(p.id)+' · '+money(sum(p.lines))),el('span',status,'badge271')),
 el('small',[p.email,date(p.submitted),p.method==='cash'?'Efectivo':'Transferencia'].filter(Boolean).join(' · ')),breakdown(p.lines));
 if(JSON.stringify(p.lines)!==JSON.stringify(p.original))card.append(details('Reparto inicial · '+money(sum(p.original)),breakdown(p.original)));
 if(p.status==='reversed'){
  const amount=money(sum(p.lines));
  const description=p.changes?.[0]?.operation==='refund'
   ?'El club ha registrado la devolución de '+amount+'. Este importe ya no cuenta como pagado.'
   :'Al anular la confirmación, los '+amount+' volvieron a quedar pendientes.'+
    (staff?' La reversión no devuelve dinero en el banco.':' Si ya pagaste, consulta con el club antes de volver a pagar.');
  card.append(el('p',description,'hint'));
 }
 if(p.reason)card.append(clubComment(p.reason));
 if(p.reviewed&&!p.changes?.length)card.append(el('small',[p.reviewer,new Date(p.reviewed).toLocaleString('es-ES')].filter(Boolean).join(' · ')));
 if(p.changes?.length)card.append(changes(p));
 const actions=group('row271 proof-actions271');
 if(p.archived)card.append(el('p','Justificante archivado. Solicítalo al club.'));
 else if(p.method!=='cash')actions.append(action('Descargar justificante',async v=>{
 const f=await rpc('download',{id:p.id});if(v!==version)return;
 const url=URL.createObjectURL(new Blob([Uint8Array.from(atob(f.file),c=>c.charCodeAt(0))],{type:f.mime}));
 const a=el('a');a.href=url;a.download=ref(p.id)+'.'+({'application/pdf':'pdf','image/png':'png','image/jpeg':'jpg'}[f.mime]);a.click();setTimeout(()=>URL.revokeObjectURL(url),20000)
 }));
 if(actions.childElementCount)card.append(actions);
 if(staff&&p.status==='confirmed'&&!p.archived)card.append(adjustment(p));
 if(!staff||p.status!=='review')return card;
 const received=number(sum(p.lines)),reason=el('textarea'),controls=[],difference=el('b');
 received.min='0.01';reason.maxLength=500;
 const form=group('foot271',field('Importe recibido en el banco (€)',received));
 for(const l of p.lines){
 const x=number(l.cents);controls.push({l,x});form.append(field(l.label+' (€)',x));
 }
 const read=()=>controls.map(({l,x})=>({key:l.key,cents:cents(x)})).filter(t=>t.cents!==0);
 function refresh(){
 const n=sum(read());ok.disabled=!(n>0&&n===cents(received));
 difference.textContent='Repartido · '+money(n||0)+(ok.disabled?' · Revisa el reparto':' · Cuadra')
 }
 const reject=action('Rechazar',async v=>{
 if(!reason.value.trim())throw Error('Indica el motivo del rechazo.');
 await rpc('reject',{id:p.id,reason:reason.value});if(v===version)await reload('Rechazado. El saldo vuelve a estar disponible.')
 });
 const edit=details('Corregir reparto o rechazar',form);
 const ok=action('Confirmar ingreso',async v=>{
 const lines=read();
 const changed=controls.some(({l,x})=>cents(x)!==l.cents);
 if(!edit.open&&(changed||reason.value.trim())){
  edit.open=true;
  throw Error('Revisa los cambios antes de confirmar el ingreso.');
 }
 if(changed&&!reason.value.trim()){reason.focus();throw Error('Indica el motivo de la corrección.');}
 if(!confirm('¿Confirmar '+money(sum(lines))+' recibidos para '+ref(p.id)+'?'))return;
 await rpc('approve',{id:p.id,lines,received:cents(received),reason:reason.value});
 if(v===version)await reload('Ingreso confirmado · '+ref(p.id))
 },true);
 form.append(difference,field('Comentario del club para la familia',reason),row(reject));form.oninput=refresh;refresh();
 actions.append(ok);
 edit.ontoggle=()=>{
  if(edit.open)form.lastElementChild.append(ok);
  else actions.append(ok);
 };
 if(!actions.parentNode)card.append(actions);
 card.append(edit);return card
}
function updateTask(count){
 if(mode!=='admin')return;
 if(count==null)delete root.dataset.pending;else root.dataset.pending=String(count);
 const badge=id('paymentTask271')?.querySelector('strong');
 if(badge)badge.textContent=count==null?'Consultar':String(count);
}
function render(message){
 root.replaceChildren();
 const {debts,payments,cash}=state;
 if(mode!=='hub')for(const c of state.credits||[])root.append(el('p','Saldo a favor · '+c.label+' · '+money(c.cents)+' · Pendiente de revisión del club.','hint'));
 if(mode==='hub'){
 const review=payments.filter(p=>p.status==='review').reduce((n,p)=>n+sum(p.lines),0);
 const due=debts.find(d=>d.due)?.due;
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid'}).format(new Date());
 const detail=group('hub-balance',el('span','Pagos pendientes'),el('strong',money(sum(debts))));
 const expired=debts.filter(d=>d.due&&d.due<today);
 const installments=debts.filter(d=>d.k.startsWith('q:'));
 if(installments.length&&installments.length!==debts.length)
  detail.append(el('small','Cuotas '+money(sum(installments))+' · Actividades '+money(sum(debts)-sum(installments))));
 if(expired.length)detail.append(el('small','Vencido · '+money(sum(expired))));
 else if(due)detail.append(el('small','Próximo vencimiento · '+date(due)));
 if(review)detail.append(el('small','En revisión · '+money(review)));
 root.append(box(row(detail,debts.length?link('Ver y pagar','/mis-inscripciones'):link('Ver historial','/mis-inscripciones#historial'))));return
 }
 if(mode==='admin'){
 const lookup=el('input');lookup.type='email';const result=el('div');
 const search=action('Consultar saldos',async v=>{
 const email=lookup.value.trim();
 result.replaceChildren();
 if(!email||!lookup.checkValidity())throw Error('Escribe un correo válido.');
 const info=await rpc('lookup',{email});
 if(version===v&&cashDialog.open&&lookup.value.trim()===email)result.append(selectDebts(info.debts,info.who))
 });
 const cashDialog=el('dialog','','cash-dialog271');
 cashDialog.setAttribute('aria-label','Registrar efectivo');
 const close=action('Cerrar',()=>cashDialog.close());
 cashDialog.append(row(el('h3','Registrar efectivo'),close),
  el('p','Busca a la familia y selecciona qué ha pagado en efectivo.'),
  field('Correo de la cuenta familiar',lookup),row(search),result);
 const clearLookup=()=>{
  result.replaceChildren();
  cashDialog.querySelector('.error271')?.remove();
 };
 lookup.oninput=clearLookup;
 lookup.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();search.click()}};
 cashDialog.onclose=()=>{lookup.value='';clearLookup()};
 const cashButton=action('Registrar efectivo',()=>{cashDialog.showModal();lookup.focus()});
 cashButton.setAttribute('aria-haspopup','dialog');
 const pending=payments.filter(p=>p.status==='review');
 updateTask(pending.length);
 const pane=details('Gestionar pagos agrupados',
 group('row271 payment-tools271',action('Actualizar pagos',()=>reload()),cashButton),
 el('h3','Transferencias pendientes de revisión · '+pending.length),
 ...(pending.length?pending.map(p=>payment(p,true)):[el('p','No hay pagos pendientes de revisión.')]),
 details('Historial de pagos',...payments.filter(p=>p.status!=='review').map(p=>payment(p,true))));
 pane.dataset.payments='';pane.classList.add('box');
 pane.open=!!message||location.hash==='#pagos'||root.dataset.open==='yes';
 pane.ontoggle=()=>{if(pane.isConnected)root.dataset.open=pane.open?'yes':'no'};
 root.append(pane,cashDialog)
 }else{
 const nav=el('nav');nav.setAttribute('aria-label','Inscripciones y pagos');
 names.forEach((name,i)=>{const b=action(name,()=>{tab=i;render()});b.setAttribute('aria-pressed',String(i===tab));nav.append(b)});
 root.append(nav);
 id('enrollment271').hidden=tab!==1;
 for(const x of id('family').children)if(![root,id('enrollment271')].includes(x)&&x.tagName==='DETAILS')x.hidden=tab!==1;
 if(tab===0){
 const review=payments.filter(p=>p.status==='review').reduce((n,p)=>n+sum(p.lines),0);
 if(review)root.append(el('p',money(review)+' en revisión. Ya se han descontado del saldo disponible.','hint'));
 root.append(selectDebts(debts));
 }else if(tab===2){
 if(!payments.length&&!cash.length&&!legacy.length)root.append(el('p','Todavía no hay pagos agrupados.'));
 root.append(...payments.map(p=>payment(p,false)),...cash.map(c=>box(el('b',c.label+' · '+money(c.cents)),el('small',(c.method==='cash'?'Efectivo':'Transferencia')+' · '+({confirmed:'Confirmado',review:'En revisión',rejected:'Rechazado',awaiting_receipt:'Falta justificante'}[c.status])+' · '+date(c.date)))),...legacy);
 root.append(row(link('Ver inscripciones','/mis-inscripciones#inscripciones'),link('Justificantes de actividades','/actividades')));
 }
 }
 if(message)root.prepend(el('p',message,'green'))
}
async function reload(message=''){
 const v=++version;
 try{
 const result=await rpc(mode==='admin'?'admin':'home');if(v!==version)return;
 state=result;render(message);
 if(message&&mode==='family')id('refreshEnrollments').click();
 if(message&&mode==='admin'){
   root.scrollIntoView?.({block:'start'});
   if(typeof window.load==='function')window.load().catch(()=>{});
 }
 }catch(e){if(v===version){updateTask(null);root.replaceChildren(el('p','No se han podido consultar los pagos.','hint'),action('Reintentar',()=>reload()))}}
}
function change(session){
 const u=session?.user?.id||null;if(u===user)return;
 user=u;version++;state=null;legacy=[];updateTask(null);delete root.dataset.open;root.replaceChildren();if(u)reload()
}
auth.subscribe(change);auth.getSession().then(change);
if(mode==='family'){
 root.addEventListener('payment-history',e=>{
   legacy=[];
   for(const r of e.detail.rows){
    let n=0;
    for(const x of r.payments.installments){
     if(x.status==='not_applicable')continue;
     n++;
     if(x.original_amount!=null||x.status==='pending')continue;
     const card=box(el('b','Cuota '+n+' · '+(r.payments.player_names||[]).join(' + ')+' · '+money(Math.round(x.amount*100))),
       el('small',(x.status==='confirmed'?'Confirmado':'En revisión')+' · '+date(x.confirmed_at||x.receipt_received_at)));
     if(x.receipt_received_at)card.append(window.downloadReceipt(r.id,x));
     legacy.push(card)
    }
   }
   for(const x of e.detail.rejections)legacy.push(box(el('b','Justificante de cuota rechazado'),el('p',x.reason)));
   if(tab===2&&state)render(root.querySelector('.green')?.textContent)
 });
 id('refreshEnrollments').addEventListener('click',e=>{if(e.isTrusted)reload()});
 window.addEventListener('hashchange',()=>{if(state){tab=location.hash==='#inscripciones'||location.hash==='#membershipRequests'?1:location.hash==='#historial'?2:0;render()}});
}
if(mode==='hub')id('hubRefresh').addEventListener('click',()=>reload());
})();
