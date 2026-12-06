const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createDatabase}=require('./database.cjs');
(async()=>{const db=await createDatabase();try{
 await require('./seed-family.cjs').seedDemoFamily(db);
 const admin='14000000-0000-4000-8000-000000000003',coach='14000000-0000-4000-8000-000000000001',other='14000000-0000-4000-8000-000000000002';
 const q=async(s,a=[])=>(await db.query(s,a)).rows;
 const as=async(id,role='authenticated')=>{await db.exec('reset role');await q("select set_config('request.jwt.claim.sub',$1,false)",[id||'']);await db.exec('set role '+role);};
 const denied=fn=>assert.rejects(fn,e=>e.code==='42501');
 await db.query(`insert into bm_pinto.registration_history(source_spreadsheet,source_sheet,source_row,season,profile) values
 ('fixture179','inscripciones',321,'2026/2027','{"name":"Ana de ejemplo","birth":"2018-04-15","category":"Benjamín","division":"Femenino","identifier":"PRIVADO","contactEmail":"privado@example.test"}'),
 ('fixture179','inscripciones',322,'2026/2027','{"name":"Jugador histórico","birth":"2013-04-15","category":"Infantil","division":"Masculino","health":"NO EXPONER","receiptLink":"NO EXPONER"}'),
 ('fixture179','inscripciones',323,'2025/2026','{"name":"Temporada anterior","category":"Infantil","division":"Masculino"}')`);
 await db.exec("insert into bm_pinto.family_history_players(source_row,player_id) select 321,id from bm_pinto.family_players where full_name='Ana de ejemplo'");
 const assignment=(await q("insert into bm_pinto.dorsal_assignments(season_year,division,number,birth_min,birth_max,player_name) values(2026,'male',93,2013,2013,'Jugador histórico') returning id"))[0].id;
 await q("insert into bm_pinto.dorsal_player_links values($1,'fixture179','Jugador histórico','2013-04-15',array[repeat('a',64)],322)",[assignment]);
 await as(null,'anon');await denied(()=>q('select public.bm_pinto_coach_teams()'));
 await as(coach);await denied(()=>q('select public.bm_pinto_coach_teams()'));await denied(()=>q("select public.bm_pinto_coach_roster('infantil:male')"));
 await as(admin);await q('select public.bm_pinto_admin_set_coach($1,true,0)',[coach]);await q('select public.bm_pinto_admin_set_coach($1,true,0)',[other]);
 await as(coach);
 let data=(await q('select public.bm_pinto_coach_teams() r'))[0].r;assert.equal(data.season,'2026/2027');assert.equal(data.teams.find(t=>t.key==='benjamin:mixed').players,2,'el histórico vinculado se reúne con el alta; el otro histórico sin vínculo se conserva separado');
 let roster=(await q("select public.bm_pinto_coach_roster('infantil:male') r"))[0].r;assert.equal(roster.total,1);assert.deepEqual(roster.players[0],{name:'Jugador histórico',dorsal:93,dorsal_status:'assigned'});
 assert.ok(!JSON.stringify(roster).includes('NO EXPONER'));assert.ok(!JSON.stringify(data).includes('privado@example'));
 await q("select public.bm_pinto_coach_set_favorite('infantil:male',true)");assert.equal((await q('select public.bm_pinto_coach_teams() r'))[0].r.teams.find(t=>t.key==='infantil:male').favorite,true);
 await denied(()=>q('select * from bm_pinto.coach_roster_179'));await denied(()=>q('select * from bm_pinto.coach_team_favorites'));
 await assert.rejects(()=>q("select public.bm_pinto_coach_set_favorite('inventado',true)"));
 await as(other);assert.equal((await q('select public.bm_pinto_coach_teams() r'))[0].r.teams.some(t=>t.favorite),false,'favoritos propios');
 await as(admin);await q('select public.bm_pinto_admin_set_coach($1,false,1)',[coach]);await as(coach);await denied(()=>q('select public.bm_pinto_coach_teams()'));await denied(()=>q("select public.bm_pinto_coach_set_favorite('infantil:male',false)"));
 await db.exec('reset role');await db.exec(fs.readFileSync(path.resolve(__dirname,'../sql/179-area-entrenadores.sql'),'utf8'));
 await q('update bm_pinto.campaign_release_state set start_year=2027');await as(other);assert.equal((await q('select public.bm_pinto_coach_teams() r'))[0].r.teams.length,0,'no mezcla campañas');
 console.log('PASS área SQL: permisos por rol, revocación, campaña, dato deportivo mínimo, histórico vinculado, dorsal y favoritos aislados.');
}finally{await db.close();}})().catch(e=>{console.error(e.stack);process.exitCode=1;});
