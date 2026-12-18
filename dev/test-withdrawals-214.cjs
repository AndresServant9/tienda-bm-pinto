'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),{createDatabase}=require('./database.cjs');
(async()=>{const db=await createDatabase(undefined,{roles204:true,performance187:true}),q=async(s,a=[])=>(await db.query(s,a)).rows,one=async(s,a=[])=>(await q(s,a))[0];
const admin='14000000-0000-4000-8000-000000000003',normal='14000000-0000-4000-8000-000000000002',manager='21400000-0000-4000-8000-000000000001';
const as=async id=>{await db.exec('reset role');const u=await one('select email from auth.users where id=$1',[id]);await q("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claims',$2,false)",[id,JSON.stringify({sub:id,email:u.email})]);await db.exec('set role authenticated');};
try{
 await require('./seed-family.cjs').seedDemoFamily(db);
 await db.exec(fs.readFileSync('sql/214-bajas-jugadores.sql','utf8'));
 await db.exec("create table bm_pinto.campaign_windows_191(start_year integer primary key,registration_enabled boolean);insert into bm_pinto.campaign_windows_191 values(2027,false);create table bm_pinto.dorsal_campaign_preparations_192(start_year integer primary key,source_year integer,prepared_at timestamptz default now(),reserved integer)");
 const campaign=fs.readFileSync('sql/192-reglas-campana.sql','utf8');await db.exec(campaign.slice(campaign.indexOf('create or replace function bm_pinto.prepare_registration_dorsals_192'),campaign.indexOf('create or replace function bm_pinto.guard_campaign_open_192')));
 await db.exec(fs.readFileSync('sql/215-bajas-dorsales-siguiente-temporada.sql','utf8'));await db.exec(fs.readFileSync('sql/216-baja-opciones-dorsal.sql','utf8'));

 await q("insert into auth.users(id,email,email_confirmed_at) values($1,'management214@example.test',now())",[manager]);
 await q("insert into bm_pinto.staff_accounts_204(user_id,management,store,version,updated_by) values($1,true,false,1,$2)",[manager,admin]);
 await db.exec("insert into bm_pinto.registration_history(source_spreadsheet,source_sheet,source_row,season,player_key,is_current,profile) values('withdraw214','test',9001,'2026/2027','withdraw214',true,'{\"name\":\"Baja de prueba\",\"birth\":\"2015-02-01\",\"category\":\"Alevín\",\"division\":\"Masculino\"}')");
 await db.exec("insert into bm_pinto.registration_history(source_spreadsheet,source_sheet,source_row,season,player_key,is_current,profile) select source_spreadsheet,source_sheet,9002,season,'keep214',true,jsonb_set(profile,'{name}','\"Jugador que sigue\"') from bm_pinto.registration_history where source_row=9001");
 await db.exec("insert into bm_pinto.registration_history(source_spreadsheet,source_sheet,source_row,season,player_key,is_current,profile) select source_spreadsheet,source_sheet,9003,season,'infantil214',true,profile||'{\"name\":\"Infantil permanente\",\"birth\":\"2013-01-01\",\"category\":\"Infantil\"}'::jsonb from bm_pinto.registration_history where source_row=9001");
 const assignment=(await one("insert into bm_pinto.dorsal_assignments(season_year,division,number,birth_min,birth_max,player_name) values(2026,'male',98,2015,2015,'Baja de prueba') returning id")).id;
 await q("insert into bm_pinto.dorsal_player_links values($1,'withdraw214','Baja de prueba','2015-02-01',array[repeat('a',64)],9001)",[assignment]);
 await as(admin);const row=(await one("select public.bm_pinto_coach_attendance_session_182('alevin:male','2026-07-07') r")).r.players.find(p=>p.name==='Baja de prueba');
 await q("select public.bm_pinto_coach_set_member_182('infantil:male',$1,true,0,'2026-07-01')",[row.key]);
 await db.exec('reset role');await q('select bm_pinto.prepare_registration_dorsals_192(2027)');await as(normal);await assert.rejects(()=>q('select public.bm_pinto_player_withdrawal_214(null,9001)'),e=>e.code==='42501');
 await as(admin);const original=(await one("select public.bm_pinto_coach_attendance_session_182('alevin:male','2026-07-07') r")).r;
 const saved=(await one("select public.bm_pinto_coach_save_session_183('alevin:male','2026-07-07','training',0,$1::jsonb) r",[JSON.stringify(original.players)])).r;
 await as(manager);let context=(await one('select public.bm_pinto_player_withdrawal_214(null,9001) r')).r;assert.equal(context.can_release,true);

 context=(await one("select public.bm_pinto_withdraw_player_214(null,9001,'2026-07-08','Prueba',false,0) r")).r;assert.equal(context.version,1);assert.equal(context.dorsals[0].number,98);assert.equal(context.dorsals[0].reserved_until,'2027-06-30');
 await db.exec('reset role');await q('select bm_pinto.prepare_registration_dorsals_192(2027)');assert.equal((await one("select state from bm_pinto.dorsal_assignments where source_key='carry:2027:'||$1::text",[assignment])).state,'released','La baja no arrastra el dorsal a la siguiente temporada');assert.equal((await one('select state from bm_pinto.dorsal_assignments where id=$1',[assignment])).state,'active');assert.equal((await one('select count(*)::int n from bm_pinto.registration_history where source_row=9001')).n,1);
 await as(admin);const extra=(await one("select public.bm_pinto_coach_attendance_session_182('infantil:male','2026-07-09') r")).r;assert.ok(!extra.players.some(p=>p.name==='Baja de prueba'),'Baja también del segundo equipo');assert.deepEqual((await one("select public.bm_pinto_coach_attendance_session_182('alevin:male','2026-07-07') r")).r.players,saved.players,'Historial conservado');
 const after=(await one("select public.bm_pinto_coach_attendance_session_182('alevin:male','2026-07-09') r")).r;assert.ok(!after.players.some(p=>p.name==='Baja de prueba'));await db.exec('reset role');assert.equal((await one("select count(*)::int n from bm_pinto.coach_roster_182 where name='Baja de prueba'")).n,0);await as(admin);
 await assert.rejects(()=>q("select public.bm_pinto_withdraw_player_214(null,9001,'2026-07-08','',true,0)"),e=>e.code==='PT409');
 await as(manager);context=(await one("select public.bm_pinto_withdraw_player_214(null,9001,'2026-07-08','',true,1) r")).r;assert.equal(context.dorsals[0].released,true);
 await db.exec('reset role');const player=(await one('select id from bm_pinto.family_players order by full_name limit 1')).id;await as(admin);const personal=(await one("select public.bm_pinto_withdraw_player_214($1,null,'2026-07-08','Baja de ficha moderna',false,0) r",[player])).r;assert.equal(personal.version,1);await db.exec('reset role');assert.equal((await one('select count(*)::int n from bm_pinto.family_players where id=$1',[player])).n,1);
 console.log('PASS 214: permisos, baja de archivo, reserva, liberación, concurrencia, sesiones nuevas e historial conservado.');
}finally{await db.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
