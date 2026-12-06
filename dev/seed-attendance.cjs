// Solo se ejecuta en localhost con BM_PINTO_ATTENDANCE_DEMO=1. Datos ficticios.
async function seedAttendance(db){
 const q=(s,a=[])=>db.query(s,a);
 for(const [row,name]of [[1601,'Ana de ejemplo'],[1602,'Pablo de ejemplo']])await q('insert into bm_pinto.family_history_players(source_row,player_id) select $1,id from bm_pinto.family_players where full_name=$2 order by id limit 1 on conflict do nothing',[row,name]);
 const names=['Bruno de ejemplo','Carla de ejemplo','Daniel de ejemplo','Elena de ejemplo','Hugo de ejemplo','Lucía de ejemplo','Marcos de ejemplo'];
 for(const [i,name]of names.entries())await q(`insert into bm_pinto.registration_history(source_spreadsheet,source_sheet,source_row,season,profile) values('attendance-demo','Plantilla ficticia',$1,'2026/2027',$2::jsonb) on conflict do nothing`,[1811+i,JSON.stringify({name,birth:'2018-03-15',category:'Benjamín',division:i%2?'Femenino':'Masculino'})]);
 const actor='14000000-0000-4000-8000-000000000003';await q("select set_config('request.jwt.claim.sub',$1,false)",[actor]);
 for(const days of [4,2]){const date=(await q("select ((now() at time zone 'Europe/Madrid')::date-$1::int)::text d",[days])).rows[0].d;
  const day=(await q('select public.bm_pinto_coach_attendance_day($1,$2) r',['benjamin:mixed',date])).rows[0].r;
  if(!day.version)await q('select public.bm_pinto_coach_save_attendance($1,$2,0,$3::jsonb)',['benjamin:mixed',date,JSON.stringify(day.players.map((p,i)=>({key:p.key,present:(i+days)%3!==0,note:i===1?'Se incorporó unos minutos después.':''})))]);
 }
 if((await q("select to_regprocedure('public.bm_pinto_coach_attendance_session_182(text,date,text)') f")).rows[0].f){
  for(const [days,kind]of [[2,'match'],[3,'training']]){const date=(await q("select ((now() at time zone 'Europe/Madrid')::date-$1::int)::text d",[days])).rows[0].d;let session=(await q('select public.bm_pinto_coach_attendance_session_182($1,$2,$3) r',['benjamin:mixed',date,kind])).rows[0].r;
   if(!session.version){session=(await q('select public.bm_pinto_coach_save_session_182($1,$2,$3,0,$4::jsonb) r',['benjamin:mixed',date,kind,JSON.stringify(session.players.map((p,i)=>({key:p.key,present:i%2===0,note:''})))])).rows[0].r;if(days===3)await q("select public.bm_pinto_coach_cancel_session_182($1,$2,$3,$4,true,'Ejemplo ficticio de sesión cancelada')",['benjamin:mixed',date,kind,session.version]);}
  }
 }
 await q("select set_config('request.jwt.claim.sub','',false)");
}
module.exports={seedAttendance};
