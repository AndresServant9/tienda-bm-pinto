const assert=require('node:assert/strict');
(async()=>{
 const RealDate=Date;let clock=RealDate.now(),calls=0,down=false,putFails=false;
 global.Date=class extends RealDate{constructor(...args){super(...(args.length?args:[clock]));}static now(){return clock;}};
 const originalError=console.error;console.error=()=>{};
 const {onRequest}=await import('../functions/api/partidos.js'),saved=new Map(),jobs=[];
 global.caches={default:{match:async key=>saved.get(key.url)?.clone(),put:async(key,response)=>{if(putFails)throw Error('Cache unavailable');saved.set(key.url,response);}}};
 global.fetch=async()=>{calls++;if(down)throw Error('Upstream timeout');return new Response('BEGIN:VCALENDAR\nBEGIN:VEVENT\nDTSTART:20270119T093000Z\nSUMMARY:Liga - J5 - Pinto vs Rival\nDESCRIPTION:Pendiente\nEND:VEVENT\nEND:VCALENDAR');};
 const run=query=>onRequest({request:new Request('https://example.test/api/partidos?'+query),waitUntil:job=>jobs.push(job)}),flush=async()=>{await Promise.all(jobs.splice(0));};
 try{
  let response=await run('equipo=227449'),first=await response.json();assert.equal(response.status,200);assert.equal(first.stale,undefined);await flush();
  const firstAt=first.checked_at;assert.ok([...saved.keys()].some(key=>key.includes('snapshot=220')));
  response=await run('equipo=227449&ignorado=1');assert.equal(response.status,200);assert.equal(calls,1);await flush();
  clock+=16*60*1000;for(const key of saved.keys())if(key.includes('version=220'))saved.delete(key);down=true;
  response=await run('equipo=227449');let stale=await response.json();assert.equal(response.status,200);assert.equal(stale.stale,true);assert.equal(stale.checked_at,firstAt);assert.equal(response.headers.get('Cache-Control'),'no-store');await flush();
  response=await run('equipo=227449&formato=ics');const agenda=await response.text();assert.equal(response.headers.get('Content-Type'),'text/calendar; charset=utf-8');assert.equal(response.headers.get('Cache-Control'),'no-store');assert.ok(agenda.replace(/\r\n /g,'').includes('Pendiente de actualizar'),'El aviso acompaña también la descarga ICS');
  down=false;clock+=60000;response=await run('equipo=227449');const recovered=await response.json();assert.equal(recovered.stale,undefined);assert.notEqual(recovered.checked_at,firstAt);await flush();
  for(const key of saved.keys())if(key.includes('version=220'))saved.delete(key);down=true;clock+=8*24*60*60*1000;
  assert.equal((await run('equipo=227449')).status,503,'No reutilizar copias de hace más de una semana');
  const wrong=new Response(JSON.stringify({...first,checked_at:new Date().toISOString(),team:225821}));saved.set('https://example.test/api/partidos?equipo=227448&snapshot=220',wrong);
  assert.equal((await run('equipo=227448')).status,503,'No mezclar equipos');
  down=false;putFails=true;global.caches.default.match=async()=>{throw Error('Cache unavailable');};
  assert.equal((await run('equipo=225350')).status,200,'Una caché averiada no impide un calendario correcto');await flush();
  console.log('PASS 199 endpoint: copia de respaldo, caducidad, fecha original, consulta recuperada, ICS con aviso, separación de equipos y tolerancia a fallos de caché.');
 }finally{global.Date=RealDate;console.error=originalError;}
})().catch(error=>{console.error(error.stack);process.exitCode=1;});
