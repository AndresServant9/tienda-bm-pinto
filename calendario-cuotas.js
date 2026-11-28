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
 function eventsFor(rows){const events=new Map();for(const row of rows||[]){const plan=row.payments;if(!plan||plan.agreement_pending)continue;let number=0;for(const payment of plan.installments||[]){if(Number(payment.amount)<=0)continue;number++;const event=eventFor(row.registration_id||row.id,payment,number);if(event)events.set(event.key,event);}}return [...events.values()].sort((a,b)=>a.start.localeCompare(b.start)||a.key.localeCompare(b.key));}
 const escape=value=>String(value).replace(/\\/g,'\\\\').replace(/\r\n|\r|\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,');
 function fold(line){const lines=[];let chunk='',bytes=0;for(const c of line){const size=new TextEncoder().encode(c).length;if(bytes+size>75){lines.push(chunk);chunk=' ';bytes=1;}chunk+=c;bytes+=size;}lines.push(chunk);return lines.join('\r\n');}
 function ics(events,now=new Date()){
  const stamp=now.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Club Balonmano Pinto//Cuotas//ES','CALSCALE:GREGORIAN'];
  for(const e of new Map(events.map(e=>[e.key,e])).values())lines.push('BEGIN:VEVENT','UID:'+escape(encodeURIComponent(e.key))+'@balonmanopinto.es','DTSTAMP:'+stamp,'DTSTART;VALUE=DATE:'+e.start.replace(/-/g,''),'DTEND;VALUE=DATE:'+e.end.replace(/-/g,''),'SUMMARY:'+escape(e.title),'DESCRIPTION:'+escape(e.description),'CLASS:PRIVATE','TRANSP:TRANSPARENT','BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:Cuota del club pendiente','TRIGGER:-P7D','END:VALARM','END:VEVENT');
  return lines.concat('END:VCALENDAR').map(fold).join('\r\n')+'\r\n';
 }
 function googleURL(e){const q=new URLSearchParams({action:'TEMPLATE',text:e.title,dates:e.start.replace(/-/g,'')+'/'+e.end.replace(/-/g,''),details:e.description,ctz:'Europe/Madrid'});return 'https://calendar.google.com/calendar/render?'+q;}
 function controls(events){
  const box=document.createElement('details');box.className='club-calendar';const summary=document.createElement('summary');summary.textContent=events.length===1?'Añadir al calendario':'Añadir cuotas al calendario';box.append(summary);
  const note=document.createElement('p');note.textContent='Se copiarán las cuotas pendientes con fecha. Si cambian o se pagan, revisa también tu calendario. Evita importar varias veces el mismo archivo.';box.append(note);
  if(!events.length){note.textContent='No hay cuotas pendientes con fecha para añadir.';return box;}
  if(events.length===1){const google=document.createElement('a');google.href=googleURL(events[0]);google.target='_blank';google.rel='noopener noreferrer';google.textContent='Google Calendar';box.append(google);}
  const download=document.createElement('button');download.type='button';download.textContent=events.length===1?'Apple / Outlook / archivo .ics':'Descargar todas (.ics)';download.onclick=()=>{const url=URL.createObjectURL(new Blob([ics(events)],{type:'text/calendar;charset=utf-8'})),link=document.createElement('a');link.href=url;link.download='cuotas-balOnmano-pinto.ics'.toLowerCase();link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};box.append(download);
  const help=document.createElement('small');help.textContent=events.length===1?'En Google se abrirá el evento para que lo guardes. El archivo .ics propone un aviso 7 días antes; tu calendario puede pedirte confirmarlo.':'Puedes importar el archivo en Google Calendar desde un ordenador, o abrirlo con un calendario compatible. Los avisos dependen de tu calendario.';box.append(help);return box;
 }
 return {eventFor,eventsFor,ics,googleURL,controls};
});
