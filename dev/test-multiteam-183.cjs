const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createDatabase}=require('./database.cjs');
(async()=>{const db=await createDatabase(undefined,{sessions182:true});try{
 const q=async(s,a=[])=>(await db.query(s,a)).rows,coach='14000000-0000-4000-8000-000000000001',admin='14000000-0000-4000-8000-000000000003',normal='14000000-0000-4000-8000-000000000002';
 const as=async(id,role='authenticated')=>{await db.exec('reset role');await q("select set_config('request.jwt.claim.sub',$1,false)",[id||'']);await db.exec('set role '+role);};
 await db.query(`insert into bm_pinto.registration_history(source_spreadsheet,source_sheet,source_row,season,profile) values
 ('fixture183','fichas',841,'2026/2027','{"name":"Infantil original","birth":"2013-04-15","category":"Infantil","division":"Masculino"}'),
 ('fixture183','fichas',842,'2026/2027','{"name":"Alevín habitual","birth":"2015-04-15","category":"Alevín","division":"Masculino"}')`);
 await db.exec(fs.readFileSync(path.resolve(__dirname,'../sql/183-jugadores-en-varios-equipos.sql'),'utf8'));
 await as(admin);await q('select public.bm_pinto_admin_set_coach($1,true,0)',[coach]);await as(coach);
 const day=async(team,date='2026-07-07')=>(await q('select public.bm_pinto_coach_attendance_session_182($1,$2) r',[team,date]))[0].r;
 const save=async(team,record,players)=>(await q('select public.bm_pinto_coach_save_session_183($1,$2,$3,$4,$5::jsonb) r',[team,record.date,'training',record.version,JSON.stringify(players)]))[0].r;
 let old=await day('infantil:male');old=await save('infantil:male',old,old.players.map(p=>({...p,present:true,note:'Se conserva'})));
 const source=await day('alevin:male'),key=source.players[0].key;
 await q("select public.bm_pinto_coach_set_member_182('infantil:male',$1,true,0,'2026-07-08')",[key]);
 assert.equal((await day('infantil:male')).players.length,1);
 const dateEdit=async(expected,date)=>(await q("select public.bm_pinto_coach_member_date_183('infantil:male',$1,$2,$3) r",[key,expected,date]))[0].r;
 assert.equal((await dateEdit(1,'2026-07-01')).version,2);
 await assert.rejects(()=>dateEdit(1,'2026-07-02'),e=>e.code==='PT409');
 assert.equal((await day('infantil:male')).players.length,1,'editar incorporación no cambia sesiones guardadas');
 assert.equal((await day('infantil:male','2026-07-09')).players.length,2,'aparece en todas las nuevas listas');
 const roster=(await q("select public.bm_pinto_coach_roster_182('infantil:male') r"))[0].r;
 assert.equal(roster.players.find(p=>p.extra).start_date,'2026-07-01');
 let updated=await save('infantil:male',old,[...old.players,{...source.players[0],present:false,note:'Sesión de infantil'}]);
 assert.equal(updated.players.length,2);assert.equal(updated.players.find(p=>p.key!==key).note,'Se conserva');
 await assert.rejects(()=>save('infantil:male',old,updated.players),e=>e.code==='PT409');
 await save('alevin:male',source,source.players.map(p=>({...p,present:true,note:'Sesión de alevín'})));
 const teams=(await q('select public.bm_pinto_coach_player_teams_183($1) r',[key]))[0].r;
 assert.equal(teams.length,2);assert.ok(teams.every(t=>t.player_key===key));
 for(const [team,present]of [['infantil:male',false],['alevin:male',true]]){const h=(await q("select public.bm_pinto_coach_session_history_182($1,'2026-07-01') r",[team]))[0].r;assert.equal(h.sessions[0].players.find(p=>p.key===key).present,present);}
 await assert.rejects(()=>save('infantil:male',updated,[...updated.players,{key:'not-a-player',present:true,note:''}]),e=>e.code==='PT409');
 await assert.rejects(()=>save('infantil:male',updated,[updated.players[0]]),e=>e.code==='PT409');
 await q("select public.bm_pinto_coach_cancel_session_182('infantil:male','2026-07-07','training',$1,true,'Cancelada')",[updated.version]);
 await assert.rejects(()=>save('infantil:male',{...updated,version:updated.version+1},updated.players),e=>e.code==='PT409');
 for(const [id,role]of [[null,'anon'],[normal,'authenticated']]){await as(id,role);await assert.rejects(()=>q('select public.bm_pinto_coach_player_teams_183($1)',[key]),e=>e.code==='42501');await assert.rejects(()=>dateEdit(2,'2026-07-02'),e=>e.code==='42501');await assert.rejects(()=>save('alevin:male',source,source.players),e=>e.code==='42501');}
 console.log('PASS 183 SQL: multiequipo, fecha editable con auditoría, incorporación explícita, estadísticas separadas, bloqueo de duplicados, versiones y permisos.');
}finally{await db.close();}})().catch(e=>{console.error(e.stack);process.exitCode=1;});

