import {TEAM_IDS,fetchTeamCalendar,calendarResponse,calendarICSResponse} from '../../lib/federation-calendar.mjs';
export async function onRequest({request,waitUntil}){
 if(request.method!=='GET')return calendarResponse({error:'Método no permitido'},405);
 const url=new URL(request.url),raw=url.searchParams.get('equipo'),team=Number(raw);
 if(!/^\d{6}$/.test(raw||'')||!TEAM_IDS.has(team))return calendarResponse({error:'Equipo no disponible'},400);
 const format=url.searchParams.get('formato')||'json';if(!['json','ics'].includes(format))return calendarResponse({error:'Formato no disponible'},400);
 const output=async response=>format==='ics'&&response.ok?calendarICSResponse(await response.json()):response;
 // Canonical key: query-string variations cannot bypass the upstream cache.
 const key=new Request(url.origin+'/api/partidos?equipo='+team+'&version=2'),cache=globalThis.caches?.default;
 if(cache){const saved=await cache.match(key);if(saved)return output(saved);}
 try{const response=calendarResponse(await fetchTeamCalendar(team));if(cache)waitUntil(cache.put(key,response.clone()));return output(response);}
 catch(error){console.error('Federation calendar unavailable',error);return calendarResponse({error:'No se pudo consultar la Federación. Abre el calendario oficial.',upstream_status:error.upstream_status||null,reason:String(error.message||error.name).slice(0,160)},503);}
}
