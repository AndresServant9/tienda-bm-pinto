// Public sports data only. Feed discovered from the official Google Calendar link.
import {withPhases} from './federation-phases.mjs';
export const TEAM_IDS=new Set([225350,225815,225816,225817,225818,225819,225820,225821,226065,226125,226126,226129,226130,226347,227448,227449]);
export const FEED_BASE='https://balonmano.isquad.es/json/equipo_google_calendar.php';
const madridClock=new Intl.DateTimeFormat('sv-SE',{
 timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit',
 hour:'2-digit',minute:'2-digit',hourCycle:'h23'
});
function localKickoff(instant){
 const parts=Object.fromEntries(madridClock.formatToParts(instant).map(p=>[p.type,p.value]));
 return {date:parts.year+'-'+parts.month+'-'+parts.day,time:parts.hour+':'+parts.minute};
}
export function parseCalendar(text,season=2026){
 if(typeof text!=='string'||text.length>1000000||!text.trim().startsWith('BEGIN:VCALENDAR')||!text.includes('END:VCALENDAR'))throw Error('Invalid calendar');
 // iSquad now emits real UTC for DTSTART with Z. Floating/Madrid times
 // and all-day fixtures already refer to the local match date.
 const unfolded=text.replace(/\r?\n[ \t]/g,''),events=[],seen=new Set();
 const decode=s=>s.replace(/\\[nN]/g,'\n').replace(/\\([,;\\])/g,'$1').trim();
 for(const chunk of unfolded.split('BEGIN:VEVENT').slice(1)){
  if(events.length>=500)throw Error('Too many events');
  const props={};for(const line of chunk.split(/\r?\n/)){const colon=line.indexOf(':');if(colon<0)continue;const key=line.slice(0,colon).split(';')[0];if(['SUMMARY','DTSTART','DESCRIPTION','LOCATION'].includes(key))props[key]=decode(line.slice(colon+1));}
  const d=/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})Z?)?$/.exec(props.DTSTART||'');if(!d)continue;
  let date=`${d[1]}-${d[2]}-${d[3]}`;
  const valid=new Date(date+'T12:00:00Z');if(!Number.isFinite(valid.getTime())||valid.toISOString().slice(0,10)!==date)continue;
  let time=d[4]&&Number(d[4])<24&&Number(d[5])<60?`${d[4]}:${d[5]}`:null;
  if(time==='00:00')time=null;
  if(time&&props.DTSTART.endsWith('Z'))({date,time}=localKickoff(new Date(date+'T'+time+':00Z')));
  if(date<`${season}-07-01`||date>`${season+1}-06-30`)continue;
  const title=props.SUMMARY||'',parts=/^(.*?) - (J\d+) - (.*?) vs (.*)$/i.exec(title);if(!parts||title.length>700)continue;
  const id=title.toLocaleLowerCase('es').replace(/\s+/g,' ').trim(),dedupe=id+'|'+props.DTSTART;if(seen.has(dedupe))continue;seen.add(dedupe);
  const raw=props.DESCRIPTION||'',status=/cancelad|anulad/i.test(raw)?'cancelled':/finalizad|disputad/i.test(raw)?'finished':/aplazad|suspendid/i.test(raw)?'postponed':'pending';
  events.push({id,date,time,competition:parts[1],round:parts[2],home:parts[3],away:parts[4],status,location:(props.LOCATION||'').slice(0,500)});
 }
 const counts=new Map();for(const e of events)counts.set(e.id,(counts.get(e.id)||0)+1);for(const e of events)if(counts.get(e.id)>1)e.id+='|'+e.date+'|'+(e.time||'');
 return events.sort((a,b)=>(a.date+(a.time||'99:99')).localeCompare(b.date+(b.time||'99:99'))||a.id.localeCompare(b.id));
}
export async function fetchTeamCalendar(team,{fetcher=fetch,now=()=>new Date()}={}){
 if(!TEAM_IDS.has(team))throw Error('Unknown team');
 const source=FEED_BASE+'?id_equipo='+team,response=await fetcher(source,{headers:{Accept:'text/calendar'},redirect:'manual',signal:AbortSignal.timeout(10000)});
 if(!response.ok){const error=Error('Calendar unavailable');error.upstream_status=response.status;throw error;}
 const reader=response.body.getReader(),decoder=new TextDecoder();let text='',length=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>1000000){await reader.cancel();throw Error('Calendar too large');}text+=decoder.decode(value,{stream:true});}text+=decoder.decode();}finally{reader.releaseLock();}
 const events=parseCalendar(text),stamp=now().toISOString();
 return {team,season:'2026/2027',checked_at:stamp,source,...withPhases(team,events),location_note:'El calendario exportado puede no incluir la sede. Comprueba los detalles en Federación.'};
}
export function calendarResponse(data,status=200){return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':status===200?'public, max-age=60, s-maxage=900':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});}
const icsEscape=s=>String(s||'').replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/,/g,'\\,').replace(/;/g,'\\;');
function utcMadrid(date,time){const noon=new Date(date+'T12:00:00Z'),hour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Madrid',hour:'2-digit',hourCycle:'h23'}).format(noon)),offset=hour-12;return new Date(Date.parse(date+'T'+time+':00Z')-offset*3600000).toISOString().replace(/[-:]/g,'').replace('.000','');}
export async function calendarICSResponse(data){
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Club Balonmano Pinto//Partidos//ES','CALSCALE:GREGORIAN','METHOD:PUBLISH','X-WR-CALNAME:Partidos Balonmano Pinto','X-WR-TIMEZONE:Europe/Madrid'];
 if(data.stale)lines.push('X-WR-CALDESC:'+icsEscape('Pendiente de actualizar. Última consulta correcta: '+data.checked_at));
 for(const e of data.events){const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(data.team+'|'+e.id)),uid=Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('')+'@balonmanopinto';
  lines.push('BEGIN:VEVENT','UID:'+uid,'DTSTAMP:'+new Date(data.checked_at).toISOString().replace(/[-:]/g,'').replace('.000',''),e.time?'DTSTART:'+utcMadrid(e.date,e.time):'DTSTART;VALUE=DATE:'+e.date.replace(/-/g,''),'SUMMARY:'+icsEscape(e.home+' vs '+e.away+(e.time?'':' (hora por confirmar)')),'DESCRIPTION:'+icsEscape([e.league,e.phase,e.group||e.competition,e.round].filter(Boolean).join(' · ')+'. Confirma los detalles en Federación.'+(data.stale?' Pendiente de actualizar. Última consulta correcta: '+data.checked_at+'.':'')), 'LOCATION:'+icsEscape(e.location));if(e.status==='cancelled')lines.push('STATUS:CANCELLED');lines.push('END:VEVENT');
 }
 lines.push('END:VCALENDAR');
 // Fold by UTF-8 bytes (RFC 5545): never split an accented character.
 const folded=lines.map(line=>{let out='',column=0;for(const char of line){const bytes=new TextEncoder().encode(char).length;if(column+bytes>74){out+='\r\n ';column=1;}out+=char;column+=bytes;}return out;}).join('\r\n')+'\r\n';
 return new Response(folded,{headers:{'Content-Type':'text/calendar; charset=utf-8','Cache-Control':data.stale?'no-store':'public, max-age=60, s-maxage=900','X-BM-Calendar-Stale':data.stale?'true':'false','X-Content-Type-Options':'nosniff'}});
}
