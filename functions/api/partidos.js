import {TEAM_IDS,fetchTeamCalendar,calendarResponse,calendarICSResponse} from '../../lib/federation-calendar.mjs';
const FRESH_MS=15*60*1000,SNAPSHOT_SECONDS=7*24*60*60;
function usable(data,team){
 const age=Date.now()-Date.parse(data?.checked_at);
 return data?.team===team&&data.season==='2026/2027'&&Array.isArray(data.events)&&data.events.length<=500&&Number.isFinite(age)&&age>=-300000&&age<=SNAPSHOT_SECONDS*1000;
}
export async function onRequest({request,waitUntil}){
 if(request.method!=='GET')return calendarResponse({error:'Método no permitido'},405);
 const url=new URL(request.url),raw=url.searchParams.get('equipo'),team=Number(raw);
 if(!/^\d{6}$/.test(raw||'')||!TEAM_IDS.has(team))return calendarResponse({error:'Equipo no disponible'},400);
 const format=url.searchParams.get('formato')||'json';if(!['json','ics'].includes(format))return calendarResponse({error:'Formato no disponible'},400);
 const output=async response=>format==='ics'&&response.ok?calendarICSResponse(await response.json()):response;
 // Claves canónicas: JSON e ICS comparten la última copia pública correcta.
 const key=new Request(url.origin+'/api/partidos?equipo='+team+'&version=220'),snapshotKey=new Request(url.origin+'/api/partidos?equipo='+team+'&snapshot=220'),cache=globalThis.caches?.default;
 async function read(cacheKey){try{const response=await cache?.match(cacheKey);if(!response?.ok)return null;const data=await response.clone().json();return usable(data,team)?{response,data}:null;}catch{return null;}}
 function remember(data,fresh){
  if(!cache)return;
  const task=(async()=>{const snapshot=calendarResponse(data);snapshot.headers.set('Cache-Control','public, max-age='+SNAPSHOT_SECONDS);const writes=[cache.put(snapshotKey,snapshot)];if(fresh)writes.push(cache.put(key,calendarResponse(data)));await Promise.allSettled(writes);})().catch(()=>{});
  if(waitUntil)waitUntil(task);
 }
 const saved=await read(key);
 if(saved&&Date.now()-Date.parse(saved.data.checked_at)<=FRESH_MS){remember(saved.data,false);return output(saved.response);}
 try{const data=await fetchTeamCalendar(team),response=calendarResponse(data);remember(data,true);return output(response);}
 catch(error){
  console.error('Federation calendar unavailable',error);
  const snapshot=await read(snapshotKey),fallback=[snapshot,saved].filter(Boolean).sort((a,b)=>Date.parse(b.data.checked_at)-Date.parse(a.data.checked_at))[0];
  if(fallback){const response=calendarResponse({...fallback.data,stale:true,stale_reason:'upstream_unavailable'});response.headers.set('Cache-Control','no-store');response.headers.set('X-BM-Calendar-Stale','true');return output(response);}
  return calendarResponse({error:'No se pudo consultar la Federación. Todavía no hay un calendario guardado para este equipo.',upstream_status:error.upstream_status||null},503);
 }
}
