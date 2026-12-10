'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{seedActivities}=require('./seed-activities-200.cjs'),{users}=require('./test-activities-200.cjs');
(async()=>{const {db,q,as,cmd,home}=await seedActivities();try{
 const query=async season=>(await q('select public.bm_pinto_activities_home_200($1) data',[season]))[0].data;
 await as(users.admin);const current=(await home()).season,year=Number(current.slice(0,4)),next=(year+1)+'/'+(year+2),previous=(year-1)+'/'+year;
 for(const season of [next,previous])await cmd('configure',{title:'Calendario '+season,season,status:'published',mode:'material',price_cents:1000,default_quantity:1});
 const h=await home();assert.equal(h.active_season,current);assert.deepEqual(h.seasons,[next,current,previous]);assert.equal((await query(next)).activities.length,1);assert.equal((await query(previous)).season,previous);
 await assert.rejects(()=>query('inventada'),e=>e.code==='PT422');await assert.rejects(()=>query((year+2)+'/'+(year+3)),e=>e.code==='PT422');
 for(const actor of [users.family,users.coach]){await as(actor);for(const season of [null,next,previous,'inventada']){const result=await query(season);assert.equal(result.season,current,'La temporada se decide en el servidor para familias y entrenadores');assert.deepEqual(result.seasons,[current]);assert.ok(result.activities.every(a=>a.season===current));}}
 await as(null,'anon');await assert.rejects(()=>query(current),e=>e.code==='42501');
 await db.exec('reset role');await q('update bm_pinto.campaign_release_state set start_year=$1',[year+1]);await as(users.family);assert.equal((await query(current)).season,next,'El cambio de temporada del club se aplica automáticamente');
 await db.exec('reset role');await db.exec(fs.readFileSync(path.join(__dirname,'../sql/203-temporadas-actividades.sql'),'utf8'));await as(users.admin);assert.equal((await home()).season,next);assert.ok((await home()).seasons.includes(current),'Se conserva el histórico para administración');
 console.log('PASS 203: temporada activa automática, lista administrativa sin duplicados, histórico y siguiente temporada, rechazo de opciones inválidas, cambio de campaña y migración repetible.');
}finally{await db.close();}})().catch(e=>{console.error(e.stack);process.exitCode=1;});
