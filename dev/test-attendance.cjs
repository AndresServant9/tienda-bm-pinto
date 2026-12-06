const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createDatabase}=require('./database.cjs');
(async()=>{const db=await createDatabase();try{
 const admin='14000000-0000-4000-8000-000000000003',coach='14000000-0000-4000-8000-000000000001',other='14000000-0000-4000-8000-000000000002';
 const q=async(s,a=[])=>(await db.query(s,a)).rows;
 const as=async(id,role='authenticated')=>{await db.exec('reset role');await q("select set_config('request.jwt.claim.sub',$1,false)",[id||'']);await db.exec('set role '+role);};
 await db.query(`insert into bm_pinto.registration_history(source_spreadsheet,source_sheet,source_row,season,profile) values
 ('fixture181','fichas',431,'2026/2027','{"name":"Asistencia Uno","birth":"2013-04-15","category":"Infantil","division":"Masculino","contactEmail":"NO EXPONER","health":"NO EXPONER"}'),
 ('fixture181','fichas',432,'2026/2027','{"name":"Asistencia Dos","birth":"2014-04-15","category":"Infantil","division":"Masculino"}')`);
 const date='2026-07-07',day=async()=>((await q('select public.bm_pinto_coach_attendance_day($1,$2) r',['infantil:male',date]))[0].r);
 const save=async(expected,players)=>((await q('select public.bm_pinto_coach_save_attendance($1,$2,$3,$4::jsonb) r',['infantil:male',date,expected,JSON.stringify(players)]))[0].r);
 await as(null,'anon');await assert.rejects(day,e=>e.code==='42501');
 await as(coach);await assert.rejects(day,e=>e.code==='42501');
 await as(admin);await q('select public.bm_pinto_admin_set_coach($1,true,0)',[coach]);await q('select public.bm_pinto_admin_set_coach($1,true,0)',[other]);
 await as(coach);let data=await day();assert.equal(data.version,0);assert.equal(data.players.length,2);assert.ok(data.players.every(p=>p.present===false));assert.ok(!JSON.stringify(data).includes('NO EXPONER'));
 const payload=data.players.map((p,i)=>({key:p.key,present:i===0,note:i?'':'Llega tarde'}));
 data=await save(0,payload);assert.equal(data.version,1);assert.equal(data.players.filter(p=>p.present).length,1);assert.equal(data.players[0].note,'Llega tarde');
 await as(other);assert.deepEqual((await day()).players,data.players,'todos los entrenadores ven el mismo día');
 await assert.rejects(()=>save(0,payload),e=>e.code==='PT409');
 await assert.rejects(()=>save(1,[payload[0],payload[0]]));
 await assert.rejects(()=>save(1,payload.map(p=>({...p,present:'true'}))));
 await assert.rejects(()=>save(1,payload.map(p=>({...p,note:'x'.repeat(501)}))));
 await assert.rejects(()=>q('select public.bm_pinto_coach_save_attendance($1,$2,$3,$4::jsonb)',['infantil:male','2099-01-01',0,JSON.stringify(payload)]));
 await assert.rejects(()=>q('select public.bm_pinto_coach_attendance_day($1,$2)',['infantil:male','2025-07-07']));
 data=await save(1,payload.map(p=>({...p,present:true})));assert.equal(data.version,2);
 let history=(await q('select public.bm_pinto_coach_attendance_history($1,$2) r',['infantil:male','2026-07-01']))[0].r;assert.equal(history.sessions.length,1);assert.ok(history.sessions[0].players.every(p=>p.present));assert.ok(!JSON.stringify(history).includes('NO EXPONER'));
 await assert.rejects(()=>q('select * from bm_pinto.coach_attendance_181'),e=>e.code==='42501');await assert.rejects(()=>q('select * from bm_pinto.coach_attendance_audit_181'),e=>e.code==='42501');
 await as(admin);await q('select public.bm_pinto_admin_set_coach($1,false,1)',[coach]);await as(coach);await assert.rejects(day,e=>e.code==='42501');await assert.rejects(()=>save(2,payload),e=>e.code==='42501');await assert.rejects(()=>q('select public.bm_pinto_coach_attendance_history($1,$2)',['infantil:male','2026-07-01']),e=>e.code==='42501');
 await db.exec('reset role');assert.equal((await q('select count(*)::int n from bm_pinto.coach_attendance_audit_181'))[0].n,2);
 // Una nueva inscripción no debe aparecer retroactivamente como ausente en un día ya guardado.
 await q(`insert into bm_pinto.registration_history(source_spreadsheet,source_sheet,source_row,season,profile) values('fixture181','fichas',433,'2026/2027','{"name":"Nuevo jugador","category":"Infantil","division":"Masculino"}')`);
 await as(other);assert.equal((await day()).players.length,2);
 // Confirmar una relación familiar cambia la clave de la plantilla, pero no
 // debe separar a la misma persona en dos filas en el historial.
 await db.exec('reset role');
 await q("insert into bm_pinto.families(id,name) values('18100000-0000-4000-8000-000000000001','Familia ficticia')");
 await q("insert into bm_pinto.family_players(id,family_id,full_name,birth,identity_key) values('18100000-0000-4000-8000-000000000002','18100000-0000-4000-8000-000000000001','Asistencia Uno','2013-04-15','fixture181')");
 await q("insert into bm_pinto.family_history_players(source_row,player_id) values(431,'18100000-0000-4000-8000-000000000002')");
 await as(other);history=(await q('select public.bm_pinto_coach_attendance_history($1,$2) r',['infantil:male','2026-07-01']))[0].r;
 assert.equal(history.sessions[0].players.find(p=>p.name==='Asistencia Uno').key,'p:18100000-0000-4000-8000-000000000002');
 assert.equal((await day()).players.length,2,'el día guardado conserva su lista original al vincular la familia');
 await db.exec('reset role');await db.exec(fs.readFileSync(path.resolve(__dirname,'../sql/181-asistencia-entrenadores.sql'),'utf8'));
 console.log('PASS asistencia SQL: roles, revocación, lista compartida, conflictos, notas, datos mínimos, historial y trazabilidad.');
}finally{await db.close();}})().catch(e=>{console.error(e.stack);process.exitCode=1;});
