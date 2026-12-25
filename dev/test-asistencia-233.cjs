'use strict';
// Ensayo con datos inventados y PostgreSQL en memoria. No requiere el respaldo del club.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {createDatabase}=require('./database.cjs');
const file=name=>fs.readFileSync(path.resolve(__dirname,'..',name),'utf8');

(async()=>{
 const db=await createDatabase(undefined,{roles204:true,performance187:true});
 const rows=async(sql,args=[])=>(await db.query(sql,args)).rows;
 const one=async(sql,args=[])=>(await rows(sql,args))[0].result;
 const actor=async id=>{
  await db.exec('reset role');
  await rows("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claims',jsonb_build_object('sub',$1::text,'email',email)::text,false) from auth.users where id=$1::uuid",[id]);
  await db.exec('set role authenticated');
 };
 const day='2026-07-07',team='infantil:male';
 const read=(kind='training',date=day,key=team)=>one('select public.bm_pinto_coach_attendance_session_182($1,$2,$3) result',[key,date,kind]);
 const save=(s,players=s.players)=>one('select public.bm_pinto_coach_save_session_183($1,$2,$3,$4,$5) result',[s.team_key,s.date,s.kind,s.version,JSON.stringify(players)]);
 const admin='14000000-0000-4000-8000-000000000003',coach='14000000-0000-4000-8000-000000000001';
 try{
  await db.exec(file('sql/214-bajas-jugadores.sql'));
  // El esquema de pruebas no incluye estadísticas. Solo se necesita la
  // tabla de asignaciones y su función real de autorización por equipo.
  await db.exec(file('sql/224-historico-equipo.sql').split('create or replace function public.bm_pinto_stats_210')[0]);
  await db.exec(file('sql/227-equipos-entrenadores.sql').split('create function public.bm_pinto_assignments_227')[0]);
  await db.exec(`insert into bm_pinto.registration_history(source_spreadsheet,source_sheet,source_row,season,profile) values
   ('fixture233','fichas',901,'2026/2027','{"name":"Titular","birth":"2013-04-15","category":"Infantil","division":"Masculino"}'),
   ('fixture233','fichas',902,'2026/2027','{"name":"Habitual","birth":"2015-04-15","category":"Alevín","division":"Masculino"}')`);
  const roster=()=>rows('select key,name,team_key,dorsal,dorsal_status from bm_pinto.coach_roster_182 order by team_key,key');
  const before=await roster();
  await actor(admin);
  const old=await read();
  const saved=await save(old,old.players.map(p=>({...p,present:true,note:'Se conserva'})));
  await rows('select public.bm_pinto_admin_set_coach($1,true,0)',[coach]);
  await db.exec('reset role');
  await rows("insert into bm_pinto.stats_team_readers_224 values($1,$2,2026,0)",[coach,team]);
  await db.exec(file('supabase/migrations/20261225194107_rendimiento_asistencia_233.sql'));
  assert.deepEqual(await roster(),before);
  await actor(admin);
  const source=await read('training',day,'alevin:male');
  const key=source.players.find(p=>p.name==='Habitual').key;
  await rows('select public.bm_pinto_coach_set_member_182($1,$2,true,0,$3)',[team,key,day]);
  await actor(coach);
  const pending=await read();
  assert.deepEqual(pending.players,saved.players);
  assert.deepEqual(pending.pending_members.map(p=>p.key),[key]);
  assert.ok(!(await read('training','2026-07-06')).players.some(p=>p.key===key));
  const match=await read('match');
  assert.equal(match.version,0);
  assert.ok(match.players.some(p=>p.key===key));
  const kept=await save(pending);
  assert.deepEqual(kept,await read());
  assert.deepEqual(kept.pending_members,pending.pending_members);
  await assert.rejects(()=>save(pending),e=>e.code==='PT409');
  await assert.rejects(()=>save(kept,kept.players.slice(1)),e=>e.code==='PT409');
  await assert.rejects(()=>save(kept,[...kept.players,{key:'ajeno',present:true}]),e=>e.code==='PT409');
  const updated=await save(kept,[...kept.players,{key,present:false,note:'   Prueba   '}]);
  assert.deepEqual(updated,await read());
  assert.deepEqual(updated.pending_members,[]);
  assert.equal(updated.players.find(p=>p.key===key).note,'Prueba');
  assert.equal(updated.players.find(p=>p.name==='Titular').note,'Se conserva');
  assert.equal((await read('match')).version,0);
  await assert.rejects(()=>read('training',day,'alevin:male'),e=>e.code==='42501');
  await assert.rejects(()=>save(source),e=>e.code==='42501');
  await actor('14000000-0000-4000-8000-000000000002');
  await assert.rejects(()=>read(),e=>e.code==='42501');
  await assert.rejects(()=>save(updated),e=>e.code==='42501');
  console.log('PASS 233 asistencia y permisos por equipo, histórico, notas, versiones, varios equipos y altas retroactivas.');
 }finally{await db.close();}
})().catch(e=>{console.error(e.message,e.code,e.where||'',e.stack?.split('\n').slice(-2));process.exitCode=1;});
