/* Exportación voluntaria: no accede a la cuenta de calendario ni guarda datos. */
((root,factory)=>{const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.ClubCalendar=api;})(typeof window==='object'?window:globalThis,()=>{
 'use strict';
 const money=new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'});
 function day(value){if(!/^\d{4}-\d{2}-\d{2}$/.test(value||''))return null;const d=new Date(value+'T12:00:00Z');return !Number.isNaN(+d)&&d.toISOString().slice(0,10)===value?d:null;}
 function eventFor(id,payment,number){
  if(payment?.status!=='pending'||!day(payment.due_on)||!Number.isFinite(Number(payment.amount))||Number(payment.amount)<=0||!id)return null;
  const end=day(payment.due_on);end.setUTCDate(end.getUTCDate()+1);
  const key=String(id)+'-'+String(payment.schedule||'standard')+'-'+String(payment.installment??number);
  return {key,title:'Pago '+number+' · Club Balonmano Pinto',amount:Number(payment.amount),start:payment.due_on,end:end.toISOString().slice(0,10),description:'Cuota pendiente: '+money.format(payment.amount)+'. Comprueba su estado actualizado en Mis inscripciones antes de pagar. Este evento es una copia y no se actualiza automáticamente.'};
 }
 function eventsFor(rows){const events=new Map();for(const row of rows||[]){const plan=row.payments;if(!plan||plan.agreement_pending)continue;let number=0;for(const payment of plan.installments||[]){if(Number(payment.amount)<=0)continue;number++;const event=eventFor(row.registration_id||row.id,payment,number);if(event){event.person=(plan.player_names||[]).filter(n=>typeof n==='string'&&!n.includes('@')).join(' y ');events.set(event.key,event);}}}return [...events.values()].sort((a,b)=>a.start.localeCompare(b.start)||a.key.localeCompare(b.key));}
 const escape=value=>String(value).replace(/\\/g,'\\\\').replace(/\r\n|\r|\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,');
 function fold(line){const lines=[];let chunk='',bytes=0;for(const c of line){const size=new TextEncoder().encode(c).length;if(bytes+size>75){lines.push(chunk);chunk=' ';bytes=1;}chunk+=c;bytes+=size;}lines.push(chunk);return lines.join('\r\n');}
 function ics(events,now=new Date()){
  const stamp=now.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Club Balonmano Pinto//Cuotas//ES','CALSCALE:GREGORIAN'];
  for(const e of new Map(events.map(e=>[e.key,e])).values())lines.push('BEGIN:VEVENT','UID:'+escape(encodeURIComponent(e.key))+'@balonmanopinto.es','DTSTAMP:'+stamp,'DTSTART;VALUE=DATE:'+e.start.replace(/-/g,''),'DTEND;VALUE=DATE:'+e.end.replace(/-/g,''),'SUMMARY:'+escape(e.title),'DESCRIPTION:'+escape(e.description),'CLASS:PRIVATE','TRANSP:TRANSPARENT','BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:Cuota del club pendiente','TRIGGER:-P7D','END:VALARM','END:VEVENT');
  return lines.concat('END:VCALENDAR').map(fold).join('\r\n')+'\r\n';
 }
 function googleURL(e){const q=new URLSearchParams({action:'TEMPLATE',text:e.title,dates:e.start.replace(/-/g,'')+'/'+e.end.replace(/-/g,''),details:e.description,ctz:'Europe/Madrid'});return 'https://calendar.google.com/calendar/render?'+q;}
 function controls(events){
  const element=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n};
  const button=text=>{const b=element('button',text);b.type='button';return b};
  const trigger=button('Añadir al calendario');
  trigger.className='calendar-trigger';trigger.setAttribute('aria-haspopup','dialog');
  trigger.onclick=()=>{
   const dialog=element('dialog');dialog.className='quota-dialog';
   dialog.setAttribute('aria-label','Añadir al calendario');
   const close=button('Cancelar');close.onclick=()=>dialog.close();
   dialog.append(element('h2','Añadir al calendario'));
   const unique=[...new Map(events.map(e=>[e.key,e])).values()];
   if(unique.length>1)dialog.append(element('p','Elige las cuotas que quieres guardar. Si varios hermanos comparten una cuota, se añade una sola vez.'));
   const list=element('div');list.className='quota-options';
   const checks=unique.map(e=>{
    const label=element('label'),check=element('input'),text=element('span');
    check.type='checkbox';check.checked=true;
    if(unique.length>1)label.append(check);
    text.append(element('strong',e.person||e.title),element('small',e.start.split('-').reverse().join('/')+' · '+money.format(e.amount)));
    label.append(text);list.append(label);return check;
   });
   const selected=()=>unique.filter((e,i)=>checks[i].checked);
   const download=button('Descargar para el calendario (.ics)'),google=element('a','Google Calendar');
   google.target='_blank';google.rel='noopener noreferrer';
   google.onclick=()=>dialog.close();
   const help=element('small');
   const update=()=>{
    const chosen=selected();download.disabled=!chosen.length;google.hidden=chosen.length!==1;
    if(chosen.length===1)google.href=googleURL(chosen[0]);else google.removeAttribute('href');
    help.textContent=chosen.length===0?'Selecciona al menos una cuota.':chosen.length===1?'Abre el evento en Google o descarga el archivo para Apple u Outlook.':'Descarga un archivo con las '+chosen.length+' cuotas para Apple, Outlook o para importarlo en Google Calendar.';
   };
   download.onclick=()=>{
    const chosen=selected();if(!chosen.length)return;
    const url=URL.createObjectURL(new Blob([ics(chosen)],{type:'text/calendar;charset=utf-8'})),a=element('a');
    a.href=url;a.download='cuotas-balonmano-pinto.ics';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);dialog.close();
   };
   list.onchange=update;update();
   dialog.append(list,help,google,download,element('small','Los cambios de fecha o de pago no se actualizan automáticamente.'),close);
   dialog.addEventListener('close',()=>{dialog.remove();trigger.focus()},{once:true});
   trigger.after(dialog);dialog.showModal();
  };
  return trigger;
 }
 return {eventFor,eventsFor,ics,googleURL,controls};
});
