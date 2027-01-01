(() => {
 'use strict';
 const node=(tag,text)=>{const el=document.createElement(tag);el.textContent=text;return el;},rpc=(name,args={})=>window.ClubAuth.authorized('/rest/v1/rpc/'+name,args),date=value=>new Intl.DateTimeFormat('es-ES',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Madrid'}).format(new Date(value));
 function downloadCard(id){const button=node('button','Descargar carné');button.type='button';const status=node('p','');status.setAttribute('role','status');const box=document.createElement('div');box.className='player-actions';box.append(button,status);button.onclick=async()=>{const user=window.ClubAuth.current()?.user?.id;button.disabled=true;status.textContent='Preparando carné…';try{const file=await window.ClubAuth.authorized('/functions/v1/descargar-carne-socio',{id});if(window.ClubAuth.current()?.user?.id!==user)return;if(file?.mime!=='application/pdf'||!file.file)throw Error();const url=URL.createObjectURL(new Blob([Uint8Array.from(atob(file.file),c=>c.charCodeAt(0))],{type:'application/pdf'})),a=node('a','');a.href=url;a.download='carne-socio-'+String(file.season||'club').replace(/[^0-9-]/g,'-')+'.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status.textContent='Carné descargado.';}catch{if(window.ClubAuth.current()?.user?.id===user)status.textContent='El carné todavía no está disponible para descargar. Revisa la validación o contacta con el club.';}finally{button.disabled=false;}};return box;}
 function history(data){
  const events=[];for(const r of data.registrations||[]){for(const p of r.payments?.installments||[]){if(p.receipt_received_at)events.push({at:p.receipt_received_at,action:'Justificante recibido · Pago '+p.installment,actor:'Familia'});if(p.confirmed_at)events.push({at:p.confirmed_at,action:'Pago confirmado · Pago '+p.installment,actor:'Club'});}}
  for(const m of data.memberships||[]){if(m.approved_at)events.push({at:m.approved_at,action:'Solicitud de socio validada',actor:'Club'});if(m.rejected_at)events.push({at:m.rejected_at,action:'Solicitud de socio rechazada',actor:'Club'});}return events;
 }
 async function timeline(target,data,isCurrent){
  target.replaceChildren(node('h2','Historial de gestiones'));const loading=node('p','Consultando historial…');target.append(loading);const events=history(data);let unavailable=false;
  try{events.push(...await rpc('bm_pinto_player_activity',{p_player_id:data.player.id}));}catch{unavailable=true;}if(!isCurrent())return;loading.remove();
  const list=document.createElement('ol');list.className='club-timeline';for(const e of events.filter(e=>e.at&&!Number.isNaN(+new Date(e.at))).sort((a,b)=>new Date(b.at)-new Date(a.at))){const li=document.createElement('li');li.append(node('strong',e.action),node('p',date(e.at)+' · '+(e.actor||'Club')));list.append(li);}target.append(list);if(!list.children.length)target.append(node('p','Todavía no hay movimientos registrados para esta ficha.'));if(unavailable)target.append(node('p','El historial ampliado no está disponible. Se muestran los movimientos que constan en las cuotas y solicitudes.'));else target.append(node('p','Los movimientos anteriores pueden no incluir quién los realizó. El historial detallado se registra desde su activación.'));
 }
 function noticesFor(data){
  const items=[],cutoff=Date.now()-30*86400000;
  const recent=value=>Number.isFinite(Date.parse(value))&&Date.parse(value)>=cutoff;
  const add=(key,text,href,at)=>items.push({key,text,href,at:Date.parse(at)||0});
  for(const r of data.registrations||[])for(const p of r.payments?.installments||[]){
   const who=(r.payments.player_names||[]).filter(n=>typeof n==='string'&&!n.includes('@')).join(' y ');
   const key='payment:'+String(r.id||r.registration_id)+':'+p.schedule+':'+p.installment;
   if(p.status==='confirmed'&&recent(p.confirmed_at))
    add(key+':paid:'+p.confirmed_at,'Cuota confirmada'+(who?' · '+who:'')+' · '+p.amount+' €','mis-inscripciones.html#historial',p.confirmed_at);
  }
  for(const r of data.rejections||[]){
   const row=data.registrations?.find(x=>(x.id||x.registration_id)===r.registration_id);
   if(!row?.payments?.installments?.some(p=>p.status==='pending'&&p.schedule===r.schedule&&p.installment===r.installment))continue;
   if(r.rejected_at&&!recent(r.rejected_at))continue;
   add('rejection:'+r.registration_id+':'+r.schedule+':'+r.installment+':'+(r.rejected_at||'pending'),'Justificante rechazado. '+r.reason,'mis-inscripciones.html#inscripciones',r.rejected_at);
  }
  for(const m of data.members||[]){
   if(m.rejected_at){if(recent(m.rejected_at))add('member:'+m.id+':rejected','Tu solicitud de socio necesita revisión. Contacta con el club.','mis-inscripciones.html#membershipRequests',m.rejected_at);}
   else if(recent(m.approved_at))add('member:'+m.id+':approved','El club ha validado tu solicitud de socio.','#hubMembers',m.approved_at);
  }
  return items.sort((a,b)=>b.at-a.at);
 }
 async function notices(target,data,isCurrent){
  const items=noticesFor(data);
  let reads=[],available=true;
  if(items.length)try{reads=await rpc('bm_pinto_notice_reads');}catch{available=false;}
  if(!isCurrent())return;
  let visible=items.filter(item=>!reads.includes(item.key)),page=0;
  function paint(){
   if(!isCurrent())return;
   target.replaceChildren();
   const card=target.closest('#noticeCard');
   if(card)card.hidden=!visible.length&&!card.querySelector('#hubActions a');
   page=Math.min(page,Math.max(0,Math.ceil(visible.length/3)-1));
   for(const item of visible.slice(page*3,page*3+3)){
    const article=document.createElement('article'),a=node('a',item.text);
    a.href=item.href;article.append(a);
    if(available){
     const close=node('button','×');close.type='button';close.title='Descartar aviso';
     close.setAttribute('aria-label','Descartar aviso · '+item.text);
     close.onclick=async()=>{
      close.disabled=true;
      try{
       await rpc('bm_pinto_notice_reads',{p_key:item.key,p_read:true});
       visible=visible.filter(x=>x.key!==item.key);paint();
      }catch{close.textContent='Reintentar';close.disabled=false;}
     };
     article.append(close);
    }
    target.append(article);
   }
   if(visible.length>3){
    const nav=document.createElement('div'),prev=node('button','Anterior'),next=node('button','Siguiente');
    prev.type=next.type='button';prev.disabled=page===0;next.disabled=(page+1)*3>=visible.length;
    prev.onclick=()=>{page--;paint()};next.onclick=()=>{page++;paint()};
    nav.append(prev,node('small',(page*3+1)+'–'+Math.min(visible.length,(page+1)*3)+' de '+visible.length),next);
    target.append(nav);
   }
   if(!available)target.append(node('small','No se ha podido consultar el estado de los avisos.'));
  }
  paint();
 }
 window.ClubGestiones={downloadCard,timeline,notices,noticesFor};
})();
