(() => {
 'use strict';
 const auth=window.ClubAuth,calendar=window.ClubCalendar,get=id=>document.getElementById(id),money=new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'}),day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'});
 const rpc=(name,args={})=>auth.authorized('/rest/v1/rpc/'+name,args),node=(tag,text,cls)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el;};
 const sections=['hubNotices','hubActions','hubTotals','hubPayments','hubCalendar','hubPlayers','hubOrders','hubMembers','hubMembership'];let generation=0,account=null;
 const link=(text,href,cls)=>{const el=node('a',text,cls);el.href=href;return el;};
 function clear(){for(const id of sections)get(id).replaceChildren();get('hubAccount').textContent='';get('hubPaymentScope').textContent='';get('hubOrderScope').textContent='';get('hubContent').hidden=true;}
 function action(count,label,href){if(!count)return;const a=link('',href);a.append(node('strong',count),node('span',label));get('hubActions').append(a);}
 async function load(){const current=++generation;
  try{
   const session=await auth.getSession();if(current!==generation)return;if(!session){await sessionChanged(null);return;}clear();get('hubStatus').textContent='Consultando tu cuenta…';get('hubRefresh').disabled=true;
   const data=await rpc('bm_pinto_my_club_summary_196');if(current!==generation)return;
   if(data?.version!==188||typeof data.admin!=='boolean'||!['registrations','members','orders','players','rejections'].every(key=>Array.isArray(data[key])))throw Error('Resumen no disponible');
   const {admin,registrations:rows,members,orders:ordered,players,rejections}=data;
   const events=calendar.eventsFor(rows),pending=rows.flatMap(r=>(r.payments?.installments||[]).filter(p=>p.status==='pending'&&Number(p.amount)>0)),reviews=rows.flatMap(r=>(r.payments?.installments||[]).filter(p=>p.status==='in_review'&&Number(p.amount)>0));
   const today=day.format(new Date()),overdue=pending.filter(p=>p.due_on&&p.due_on<today),awaitingMembers=members.filter(m=>!m.rejected_at&&m.awaiting_receipt),memberReviews=members.filter(m=>!m.rejected_at&&!m.approved_at&&!m.awaiting_receipt);
   action(overdue.length,'Cuotas vencidas por revisar','mis-inscripciones.html');action(pending.length-overdue.length,'Cuotas pendientes','mis-inscripciones.html');action(reviews.length,'Justificantes en revisión','mis-inscripciones.html');action(awaitingMembers.length,'Solicitudes de socio por completar','socios.html');action(memberReviews.length,'Solicitudes de socio en revisión','mis-inscripciones.html#membershipRequests');
   if(!get('hubActions').children.length)get('hubActions').append(node('p','No hay acciones pendientes en las gestiones consultadas.','hub-empty'));
   get('hubAccount').textContent=session.user.email;get('hubPaymentScope').textContent='Importes de las inscripciones vinculadas. Cada inscripción compartida se cuenta una sola vez.';
   for(const [name,key] of [['Total','total'],['Pagado','confirmed'],['En revisión','in_review'],['Pendiente','pending']]){const value=rows.reduce((s,r)=>s+(Number(r.payments?.[key])||0),0),box=node('div');box.append(node('span',name),node('strong',rows.length?money.format(value):'—'));get('hubTotals').append(box);}
   if(!rows.length)get('hubPayments').append(node('p','Todavía no hay cuotas de nuevas inscripciones vinculadas a esta cuenta.','hub-empty'));
   if(players.some(p=>p.has_archive)&&!rows.length)get('hubPayments').append(node('p','Los pagos de las inscripciones del formulario anterior se controlan en el Excel del club.','hub-warning'));
   if(rows.some(r=>r.payments?.agreement_pending))get('hubPayments').append(node('p','Hay un acuerdo de pago pendiente de concretar con el club.','hub-warning'));
   for(const event of events.slice(0,3)){const article=node('article');article.append(node('h3',event.title),node('p',event.start.split('-').reverse().join('/')+' · '+money.format(event.amount)),calendar.controls([event]));get('hubPayments').append(article);}if(events.length)get('hubCalendar').append(calendar.controls(events));
   for(const p of players){const article=node('article');article.append(link(p.name,'ficha-jugador.html?player='+encodeURIComponent(p.id)+'&return=mi-club.html'),node('p',p.category||'Ficha del jugador'));if(p.membership_state){const m=p.membership_state;article.append(node('p',m.player.is_member?'Socio/a · '+m.season:'Socio propio no confirmado · '+m.season));for(const g of m.guardians||[])article.append(node('p',({mother:'Madre socia',father:'Padre socio',guardian:'Responsable socio/a'})[g.relationship]+': '+g.name));}article.append(link('Renovar inscripción','inscripciones.html?renovar='+encodeURIComponent(p.id),'hub-link'));get('hubPlayers').append(article);}
   if(!players.length)get('hubPlayers').append(node('p',admin?'Consulta las fichas de jugadores desde Gestión del club. Este resumen no mezcla los datos de todo el club con tu cuenta personal.':'No hay fichas de jugadores vinculadas a tu cuenta.','hub-empty'));
   get('hubOrderScope').textContent='Pedidos recientes de tu cuenta y de las fichas familiares autorizadas.';
   for(const o of ordered.slice(0,3)){const article=node('article');article.append(node('h3',o.reference),node('p',o.scope+' · '+money.format(o.total_cents/100)+' · '+({confirmed:'Pago confirmado',receipt_received:'En revisión por el club',awaiting_transfer:'Pendiente de justificante'}[o.payment_status]||'Consultar pedido')));if(o.profile)article.append(link('Ver pedido familiar','ficha-jugador.html?player='+encodeURIComponent(o.profile)+'#playerOrders'));get('hubOrders').append(article);}if(!ordered.length)get('hubOrders').append(node('p','No hay pedidos recientes asociados a las cuentas consultadas.','hub-empty'));
   window.ClubMemberAccount?.render(get('hubMembership'),data.account_membership);
   if(members.length)get('hubMembers').append(node('h3','Solicitudes realizadas desde la app'));
   for(const m of members){const article=node('article');article.append(node('h3',m.full_name||'Solicitud de socio'),node('p',m.season+' · '+(m.rejected_at?'Rechazada':m.awaiting_receipt?'Pendiente de justificante':m.approved_at?'Validada':'En revisión')));if(m.approved_at&&!m.rejected_at)article.append(node('p',m.card_state==='sent'?'Carné enviado.':'Carné en preparación.'));if(m.approved_at&&!m.rejected_at&&m.is_campaign!==false&&window.ClubGestiones)article.append(window.ClubGestiones.downloadCard(m.id));get('hubMembers').append(article);}
   if(window.ClubGestiones&&get('hubNotices'))void window.ClubGestiones.notices(get('hubNotices'),{registrations:rows,members,rejections},()=>current===generation);
   get('hubContent').hidden=false;get('hubStatus').textContent='';
  }catch{if(current===generation){clear();get('hubStatus').textContent='No se pudo consultar tu cuenta. Vuelve a intentarlo.';}}finally{if(current===generation)get('hubRefresh').disabled=false;}
 }
 async function sessionChanged(session){const next=session?.user?.id||null;if(next===account)return;account=next;generation++;clear();get('hubLogin').hidden=Boolean(next);get('hubRefresh').disabled=false;get('hubStatus').textContent=next?'Consultando tu cuenta…':'Inicia sesión para consultar tu cuenta.';if(next)await load();}
 get('hubLogin').onclick=()=>window.ClubAccount.open();get('hubRefresh').onclick=load;auth.subscribe(sessionChanged);auth.getSession().then(sessionChanged).catch(()=>{get('hubStatus').textContent='No se pudo comprobar la sesión.';});
})();
