const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createDatabase}=require('./database.cjs');
(async()=>{const db=await createDatabase();try{
 const admin='14000000-0000-4000-8000-000000000003',coach='14000000-0000-4000-8000-000000000001',normal='14000000-0000-4000-8000-000000000002',q=async(s,a=[])=>(await db.query(s,a)).rows;
 const as=async(id,role='authenticated')=>{await db.exec('reset role');await q("select set_config('request.jwt.claim.sub',$1,false)",[id||'']);await db.exec('set role '+role);};
 await db.query(`insert into bm_pinto.registration_history(source_spreadsheet,source_sheet,source_row,season,profile) values
 ('fixture182','fichas',831,'2026/2027','{"name":"Infantil de ejemplo","birth":"2013-04-15","category":"Infantil","division":"Masculino","contactEmail":"NO EXPONER","health":"NO EXPONER"}'),
 ('fixture182','fichas',832,'2026/2027','{"name":"Alevín nuevo","birth":"2015-04-15","category":"Alevín","division":"Masculino","contactEmail":"NO EXPONER"}')`);
 await as(admin);await q('select public.bm_pinto_admin_set_coach($1,true,0)',[coach]);await as(coach);
 const old=(await q("select public.bm_pinto_coach_attendance_day('infantil:male','2026-07-07') r"))[0].r;
 await q("select public.bm_pinto_coach_save_attendance('infantil:male','2026-07-07',0,$1::jsonb)",[JSON.stringify(old.players.map(p=>({key:p.key,present:true,note:''})))]);
 const migration=fs.readFileSync(path.resolve(__dirname,'../sql/182-sesiones-y-jugadores-habituales.sql'),'utf8');await db.exec('reset role');await db.exec(migration);
 const session=async(kind='training',date='2026-07-07')=>(await q('select public.bm_pinto_coach_attendance_session_182($1,$2,$3) r',['infantil:male',date,kind]))[0].r;
 const history=async(include=false)=>(await q("select public.bm_pinto_coach_session_history_182('infantil:male','2026-07-01','all',$1) r",[include]))[0].r;
 const save=async(kind,date,expected,players)=>(await q('select public.bm_pinto_coach_save_session_182($1,$2,$3,$4,$5::jsonb) r',['infantil:male',date,kind,expected,JSON.stringify(players)]))[0].r;
 const cancel=async(kind,version,enabled)=>(await q("select public.bm_pinto_coach_cancel_session_182('infantil:male','2026-07-07',$1,$2,$3,'Corrección de ejemplo') r",[kind,version,enabled]))[0].r;
 await as(null,'anon');await assert.rejects(session,e=>e.code==='42501');await as(normal);await assert.rejects(history,e=>e.code==='42501');
 await as(coach);assert.equal((await session()).version,1,'se migra la asistencia ya guardada');assert.equal((await history()).sessions.length,1);
 const match=await session('match');await save('match','2026-07-07',0,match.players.map(p=>({key:p.key,present:false,note:''})));assert.equal((await history()).sessions.length,2,'dos sesiones el mismo día');
 await assert.rejects(()=>save('match','2026-07-07',0,match.players),e=>e.code==='PT409');
 let result=await cancel('match',1,true);assert.equal(result.cancelled,true);assert.equal((await history()).sessions.length,1);assert.equal((await history(true)).sessions.filter(s=>s.cancelled).length,1);await assert.rejects(()=>save('match','2026-07-07',2,match.players),e=>e.code==='PT409');
 result=await cancel('match',2,false);assert.equal(result.cancelled,false);assert.equal(result.version,3);assert.equal((await history()).sessions.length,2);
 let found=(await q("select public.bm_pinto_coach_find_players_182('infantil:male','alevin') r"))[0].r;assert.equal(found.length,1);assert.ok(!JSON.stringify(found).includes('NO EXPONER'));
 const key=found[0].key;const setMember=async(enabled,version,start='2026-07-08')=>(await q("select public.bm_pinto_coach_set_member_182('infantil:male',$1,$2,$3,$4) r",[key,enabled,version,start]))[0].r;
 await setMember(true,0);assert.equal((await session('training','2026-07-09')).players.length,2);assert.equal((await session('training','2026-07-07')).players.length,1,'no añade faltas retroactivas');
 assert.equal((await q("select public.bm_pinto_coach_roster_182('alevin:male') r"))[0].r.total,1,'mantiene su equipo de origen');
 const withAdded=await session('training','2026-07-09');await save('training','2026-07-09',0,withAdded.players.map(p=>({key:p.key,present:true,note:''})));await setMember(false,1);assert.equal((await session('training','2026-07-10')).players.length,1);assert.equal((await session('training','2026-07-09')).players.length,2,'conserva las sesiones anteriores del jugador');
 await assert.rejects(()=>setMember(true,1),e=>e.code==='PT409');await setMember(true,2,'2026-07-12');assert.equal((await session('training','2026-07-11')).players.length,1);assert.equal((await session('training','2026-07-12')).players.length,2);
 await db.exec('reset role');await q("insert into bm_pinto.families(id,name) values('18200000-0000-4000-8000-000000000001','Familia de ejemplo')");await q("insert into bm_pinto.family_players(id,family_id,full_name,birth,identity_key) values('18200000-0000-4000-8000-000000000002','18200000-0000-4000-8000-000000000001','Alevín nuevo','2015-04-15','fixture182')");await q("insert into bm_pinto.family_history_players(source_row,player_id) values(832,'18200000-0000-4000-8000-000000000002')");await as(coach);assert.equal((await session('training','2026-07-12')).players.length,2,'vincular una familia no duplica al habitual');assert.equal((await q("select public.bm_pinto_coach_roster_182('infantil:male') r"))[0].r.players.filter(p=>p.extra).length,1);assert.equal((await history()).sessions.find(s=>s.date==='2026-07-09').players.find(p=>p.name==='Alevín nuevo').key,'p:18200000-0000-4000-8000-000000000002');
 await assert.rejects(()=>q('select * from bm_pinto.coach_team_members_182'),e=>e.code==='42501');await assert.rejects(()=>q('select * from bm_pinto.coach_sessions_182'),e=>e.code==='42501');
 await as(normal);await assert.rejects(()=>setMember(true,3),e=>e.code==='42501');await assert.rejects(()=>cancel('training',1,true),e=>e.code==='42501');
 await as(coach);await cancel('training',1,true);await db.exec('reset role');await db.exec(migration);await as(coach);assert.equal((await session()).cancelled,true,'reaplicar no recupera sesiones canceladas');
 await as(admin);await q('select public.bm_pinto_admin_set_coach($1,false,1)',[coach]);await as(coach);await assert.rejects(session,e=>e.code==='42501');await assert.rejects(()=>setMember(false,3),e=>e.code==='42501');
 console.log('PASS 182 SQL: migración sin pérdida, dos sesiones por día, cancelar/recuperar con auditoría, habituales permanentes, identidad única, permisos y concurrencia.');
}finally{await db.close();}})().catch(e=>{console.error(e.stack);process.exitCode=1;});
