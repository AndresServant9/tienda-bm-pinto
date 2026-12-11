'use strict';
// Solo datos sintéticos, para pruebas locales. No importar en la base del club.
async function seedPlayers205(db){
 const q=(s,a=[])=>db.query(s,a),reg='20500000-0000-4000-8000-000000000001';
 const players=[{name:'205 Ána Menor',category:'Alevín',division:'female',team:'standard'},{name:'205 Beatriz Adulta',category:'Sénior',division:'female',team:'standard'},{name:'205 Carlos Nacional',category:'Sénior',division:'male',team:'national'}];
 const details={privacy:{version:'2027-2028-v3'},contact:{name:'Responsable sintético',email:'responsable@example.test',phone:'+34600000000'},family:{additional:{name:'Segundo responsable',identifier:'00000000T',email:'segundo@example.test',phone:'600000001'}},players:[{birth:'2015-03-15',playerId:'',guardianId:'11111111H'},{birth:'2000-02-01',playerId:'22222222J',guardianId:''},{birth:'2001-02-01',playerId:'33333333P',guardianId:''}]};
 await q('insert into bm_pinto.registration_tests(id,summary,received_at) values($1,$2::jsonb,$3)',[reg,JSON.stringify({registration_day:'2026-12-11',players}),'2026-12-11T12:00:00Z']);
 await q('insert into bm_pinto.registration_test_details(registration_id,details) values($1,$2::jsonb)',[reg,JSON.stringify(details)]);
 const family=(await q("insert into bm_pinto.families(name) values('Familia sintética 205') returning id")).rows[0].id;
 const child=(await q("select bm_pinto.family_player($1,$2,$3,'{}',null) id",[family,players[0].name,details.players[0].birth])).rows[0].id;
 await q('insert into bm_pinto.family_registration_players values($1,0,$2)',[reg,child]);
 const histories=[
  [2051,'2027/2028','205-linked',{name:players[0].name,birth:details.players[0].birth,category:'Alevín',division:'Femenino',identifier:'11111111H',contactEmail:'anterior@example.test'}],
  [2052,'2026/2027','205-old',{name:'205 Diego Archivo',birth:'2013-01-03',category:'Infantil',division:'Masculino',identifier:'44444444A',contactEmail:'archivo@example.test'}],
  [2053,'2026/2027','205-withdrawn',{name:'205 Elena Baja',birth:'2011-01-01',category:'Cadete',division:'Femenino',identifier:'55555555K'}],
  [2054,'2026/2027','205-same-name-a',{name:'205 Homónimo',birth:'2015-01-01',category:'Alevín',division:'Masculino',identifier:'66666666Q'}],
  [2055,'2026/2027','205-same-name-b',{name:'205 Homónimo',birth:'2015-01-01',category:'Alevín',division:'Masculino',identifier:'66666666Q'}]
 ];
 for(const [row,season,key,profile]of histories)await q("insert into bm_pinto.registration_history(source_spreadsheet,source_sheet,source_row,season,player_key,is_current,profile) values('205-synthetic','205-synthetic',$1,$2,$3,true,$4::jsonb)",[row,season,key,JSON.stringify(profile)]);
 await q('insert into bm_pinto.family_history_players values(2051,$1)',[child]);
 await db.exec("insert into bm_pinto.coach_roster_states_180 values(2026,'205-withdrawn','withdrawn','Prueba sintética',now())");
 const assignment=(await q("insert into bm_pinto.dorsal_assignments(season_year,division,number,birth_min,birth_max,player_name,state,source_key) values(2027,'female',38,2015,2015,'205 Ána Menor','active','205-synthetic') returning id")).rows[0].id;
 await q('insert into bm_pinto.registration_dorsals values($1,0,$2,38)',[reg,assignment]);
 return {reg,child};
}
module.exports={seedPlayers205};
