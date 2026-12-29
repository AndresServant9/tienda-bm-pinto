'use strict';
const http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path'),{createDatabase}=require('./database.cjs');
const root=path.resolve(__dirname,'..'),userId='14000000-0000-4000-8000-000000000001';
const user={id:userId,email:'familia@example.test',email_confirmed_at:'2026-11-01T12:00:00Z',user_metadata:{full_name:'Familia de ejemplo',phone:'600000000'}};
const demoAccounts=[{token:'local-dorsales-only',refresh:'local-refresh-only',user},{token:'local-other-only',refresh:'local-refresh-other',user:{...user,id:'14000000-0000-4000-8000-000000000002',email:'otra@example.test'}},{token:'local-admin-only',refresh:'local-refresh-admin',user:{...user,id:'14000000-0000-4000-8000-000000000003',email:'admin@example.test'}}];
const developmentPort=Number(process.env.BM_PINTO_DEVELOPMENT_PORT||8140);
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.svg':'image/svg+xml','.jpg':'image/jpeg','.webp':'image/webp','.webmanifest':'application/manifest+json'};
let serial=Promise.resolve();
let sheetSource;
const matchCache=new Map();
async function getSheetSource(){
 if(!sheetSource)sheetSource=(async()=>{
  const {createReadOnlySource}=require('./private-source.cjs');
  const records=JSON.parse(await fs.readFile(path.resolve(__dirname,'../../private-dorsales/140-registros.json'),'utf8'));
  return createReadOnlySource(records);
 })().catch(e=>{sheetSource=undefined;throw e;});
 return sheetSource;
}
(async()=>{await fs.mkdir(path.join(root,'.dev-data'),{recursive:true});const db=await createDatabase(path.join(root,'.dev-data',process.env.BM_PINTO_DEVELOPMENT_DATA||'database'),{sessions182:true,sessions183:true,matches185:process.env.BM_PINTO_MATCHES_DEMO==='1',plans186:process.env.BM_PINTO_MATCHES_DEMO==='1',performance187:process.env.BM_PINTO_PERFORMANCE_DEMO==='1',hub188:true,panel189:true,season190:true,profile196:true});
 await require('./seed-family.cjs').seedDemoFamily(db);
 await require('./seed-adult.cjs').seedDemoAdult(db);
 for(const account of demoAccounts)await db.query("update auth.users set raw_user_meta_data=$2::jsonb where id=$1 and coalesce(raw_user_meta_data,'{}'::jsonb)='{}'::jsonb",[account.user.id,JSON.stringify(account.user.user_metadata)]);
 if(process.env.BM_PINTO_MATCHES_DEMO==='1')await require('./seed-matches.cjs').seedMatches(db);
 if(process.env.BM_PINTO_ATTENDANCE_DEMO==='1')await require('./seed-attendance.cjs').seedAttendance(db);
 const server=http.createServer(async(req,res)=>{try{
  const url=new URL(req.url,'http://127.0.0.1');
  if(url.pathname==='/api/partidos'){
   const {TEAM_IDS,fetchTeamCalendar,calendarICSResponse}=await import('../lib/federation-calendar.mjs'),id=Number(url.searchParams.get('equipo'));
   if(req.method!=='GET'||!TEAM_IDS.has(id)){res.writeHead(400);res.end();return;}
   try{let saved=matchCache.get(id);if(!saved||Date.now()-saved.at>900000){saved={at:Date.now(),data:await fetchTeamCalendar(id)};matchCache.set(id,saved);}if(url.searchParams.get('formato')==='ics'){const agenda=await calendarICSResponse(saved.data);res.writeHead(200,{'Content-Type':'text/calendar; charset=utf-8'});res.end(await agenda.text());}else{res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(saved.data));}}catch{res.writeHead(503,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'Federación no disponible'}));}return;
  }
  if(url.pathname.startsWith('/__test__/')){
   if(req.headers.origin && req.headers.origin!=='http://127.0.0.1:'+developmentPort){res.writeHead(403);res.end();return;}
   let raw='';for await(const part of req){raw+=part;if(raw.length>8000000)throw Error('Peticion demasiado grande');}const body=raw?JSON.parse(raw):{};const endpoint=url.pathname.slice('/__test__'.length);
   const send=(value,status=200)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value));};
   const demoAccount=demoAccounts.find(a=>'Bearer '+a.token===req.headers.authorization);
   if(endpoint==='/auth/v1/token'){const account=demoAccounts.find(a=>body.email===a.user.email||body.refresh_token===a.refresh);if(!account)return send({message:'Usa una cuenta ficticia: familia@example.test, otra@example.test o admin@example.test'},400);return send({access_token:account.token,refresh_token:account.refresh,expires_in:3600,token_type:'bearer',user:account.user});}
   if(endpoint==='/auth/v1/user'){
    if(!demoAccount)return send({message:'Inicia sesion de prueba'},401);
    const action=async()=>{const row=(await db.query('select raw_user_meta_data from auth.users where id=$1',[demoAccount.user.id])).rows[0];return send({...demoAccount.user,user_metadata:Object.keys(row?.raw_user_meta_data||{}).length?row.raw_user_meta_data:demoAccount.user.user_metadata});};
    serial=serial.then(action,action);await serial;return;
   }
   if(endpoint==='/auth/v1/logout')return send({});
   if(endpoint.startsWith('/auth/'))return send({message:'Solo acceso con cuenta ficticia. No se envian correos.'},400);
   const rpc=endpoint.split('/').pop();
   if(req.headers['x-club-dorsal-source']==='sheet'){
    if(rpc==='bm_pinto_dorsal_options'){
     try{return send(await (await getSheetSource()).options(body));}
     catch{return send({code:'SOURCE_UNAVAILABLE',message:'La copia privada de la hoja no está disponible o los datos de consulta no son válidos.'},503);}
    }
    if(rpc==='bm_pinto_is_admin'||rpc==='bm_pinto_check_public_member')return send(false);
    return send({code:'READ_ONLY',message:'Consulta de la hoja: no se permiten envíos ni cambios.'},403);
   }
   if(rpc==='bm_pinto_is_admin')return send(demoAccount?.user.email==='admin@example.test');
   if(rpc==='bm_pinto_check_public_member')return send(false);
   if(['bm_pinto_list_registration_tests','bm_pinto_registration_test_payment_states','bm_pinto_review_membership_test','bm_pinto_membership_card_routes','bm_pinto_manage_membership_requests'].includes(rpc)){
    return demoAccount?.user.email==='admin@example.test'?send([]):send({message:'Solo el administrador de prueba puede consultar este panel'},403);
   }
   if(rpc==='bm_pinto_my_registration_test_receipt_rejections')return send([]);
   if(rpc==='bm_pinto_my_registration_test_membership_discount')return send({discount:0});
   if(rpc==='bm_pinto_my_membership_test_requests'||rpc==='bm_pinto_my_membership_requests')return send([]);
   const calls={bm_pinto_dorsal_options:['select public.bm_pinto_dorsal_options($1::date,$2,$3) as data',[body.p_birth,body.p_division,body.p_name||'']],bm_pinto_submit_registration_test_details:['select public.bm_pinto_submit_registration_test_details($1::uuid,$2::jsonb,$3,$4::jsonb) as data',[body.submission_id,JSON.stringify(body.submission),body.first_receipt,JSON.stringify(body.p_details)]],bm_pinto_registration_dorsals:['select public.bm_pinto_registration_dorsals($1::uuid) as data',[body.p_id]],bm_pinto_my_registration_dorsals:['select public.bm_pinto_my_registration_dorsals() as data',[]],bm_pinto_my_registration_tests:['select public.bm_pinto_my_registration_tests() as data',[]]};
   Object.assign(calls,{bm_pinto_confirm_player_purchases:['select public.bm_pinto_confirm_player_purchases($1,$2) as data',[body.p_player_id,body.p_email]],bm_pinto_revoke_player_purchases:['select public.bm_pinto_revoke_player_purchases($1,$2) as data',[body.p_player_id,body.p_email]],bm_pinto_link_player_account:['select public.bm_pinto_link_player_account($1,$2) as data',[body.p_player_id,body.p_email]],bm_pinto_confirm_family_contact:['select public.bm_pinto_confirm_family_contact($1,$2,$3,$4) as data',[body.p_family_id,body.p_email,body.p_name??null,body.p_relationship||'guardian']],bm_pinto_revoke_family_contact:['select public.bm_pinto_revoke_family_contact($1) as data',[body.p_contact_id]],bm_pinto_family_players:['select public.bm_pinto_family_players() as data',[]],bm_pinto_my_registration_history:['select public.bm_pinto_my_registration_history() as data',[]],bm_pinto_admin_registration_history:['select public.bm_pinto_admin_registration_history() as data',[]],bm_pinto_player_dossier:['select public.bm_pinto_player_dossier($1::uuid) as data',[body.p_player_id]],bm_pinto_open_player_source:['select public.bm_pinto_open_player_source($1::uuid,$2::int,$3::int,$4::text) as data',[body.p_registration_id??null,body.p_player_index??0,body.p_history_row??null,body.p_account_email??null]],bm_pinto_link_family_account:['select public.bm_pinto_link_family_account($1::uuid,$2) as data',[body.p_family_id,body.p_email]],bm_pinto_set_player_photo:['select public.bm_pinto_set_player_photo($1::uuid,$2) as data',[body.p_player_id,body.p_image??null]]});
   Object.assign(calls,{
    bm_pinto_admin_coach_accounts:['select public.bm_pinto_admin_coach_accounts($1,$2,$3,$4) as data',[body.p_query??'',body.p_filter??'coaches',body.p_offset??0,body.p_limit??20]],
    bm_pinto_admin_set_coach:['select public.bm_pinto_admin_set_coach($1::uuid,$2::boolean,$3::integer) as data',[body.p_user_id,body.p_enabled,body.p_expected]],
    bm_pinto_my_club_roles:['select public.bm_pinto_my_club_roles() as data',[]]
    ,bm_pinto_coach_teams:['select public.bm_pinto_coach_teams() as data',[]]
    ,bm_pinto_coach_roster:['select public.bm_pinto_coach_roster($1,$2,$3) as data',[body.p_team_key,body.p_offset??0,body.p_limit??50]]
    ,bm_pinto_coach_set_favorite:['select public.bm_pinto_coach_set_favorite($1,$2) as data',[body.p_team_key,body.p_favorite]]
    ,bm_pinto_coach_attendance_day:['select public.bm_pinto_coach_attendance_day($1,$2::date) as data',[body.p_team_key,body.p_day]]
    ,bm_pinto_coach_save_attendance:['select public.bm_pinto_coach_save_attendance($1,$2::date,$3,$4::jsonb) as data',[body.p_team_key,body.p_day,body.p_expected,JSON.stringify(body.p_players)]]
    ,bm_pinto_coach_attendance_history:['select public.bm_pinto_coach_attendance_history($1,$2::date) as data',[body.p_team_key,body.p_month]]
    ,bm_pinto_coach_teams_182:['select public.bm_pinto_coach_teams_182() as data',[]]
    ,bm_pinto_coach_roster_182:['select public.bm_pinto_coach_roster_182($1,$2,$3) as data',[body.p_team_key,body.p_offset??0,body.p_limit??50]]
    ,bm_pinto_coach_find_players_182:['select public.bm_pinto_coach_find_players_182($1,$2) as data',[body.p_team_key,body.p_query]]
    ,bm_pinto_coach_set_member_182:['select public.bm_pinto_coach_set_member_182($1,$2,$3,$4,$5::date) as data',[body.p_team_key,body.p_player_key,body.p_enabled,body.p_expected,body.p_start_date]]
    ,bm_pinto_coach_attendance_session_182:['select public.bm_pinto_coach_attendance_session_182($1,$2::date,$3) as data',[body.p_team_key,body.p_day,body.p_kind]]
    ,bm_pinto_coach_save_session_182:['select public.bm_pinto_coach_save_session_182($1,$2::date,$3,$4,$5::jsonb) as data',[body.p_team_key,body.p_day,body.p_kind,body.p_expected,JSON.stringify(body.p_players)]]
    ,bm_pinto_coach_cancel_session_182:['select public.bm_pinto_coach_cancel_session_182($1,$2::date,$3,$4,$5,$6) as data',[body.p_team_key,body.p_day,body.p_kind,body.p_expected,body.p_cancelled,body.p_reason]]
    ,bm_pinto_coach_session_history_182:['select public.bm_pinto_coach_session_history_182($1,$2::date,$3,$4) as data',[body.p_team_key,body.p_month,body.p_kind??'all',body.p_include_cancelled??false]]
   });
   Object.assign(calls,{bm_pinto_coach_member_date_183:['select public.bm_pinto_coach_member_date_183($1,$2,$3,$4::date) as data',[body.p_team_key,body.p_player_key,body.p_expected,body.p_start_date]],bm_pinto_coach_player_teams_183:['select public.bm_pinto_coach_player_teams_183($1) as data',[body.p_player_key]],bm_pinto_coach_save_session_183:['select public.bm_pinto_coach_save_session_183($1,$2::date,$3,$4,$5::jsonb) as data',[body.p_team_key,body.p_day,body.p_kind,body.p_expected,JSON.stringify(body.p_players)]]});
   Object.assign(calls,{bm_pinto_coach_matches_185:['select public.bm_pinto_coach_matches_185($1) as data',[body.p_team_key]],bm_pinto_player_matches_185:['select public.bm_pinto_player_matches_185($1::uuid) as data',[body.p_player_id]]});
   Object.assign(calls,{bm_pinto_coach_venues_186:['select public.bm_pinto_coach_venues_186() as data',[]],bm_pinto_coach_add_venue_186:['select public.bm_pinto_coach_add_venue_186($1,$2,$3) as data',[body.p_name,body.p_town,body.p_address]],bm_pinto_coach_save_match_186:['select public.bm_pinto_coach_save_match_186($1,$2,$3::date,$4::time,$5::uuid,$6::timestamp,$7,$8,$9,$10::date,$11::time,$12,$13) as data',[body.p_team,body.p_identity,body.p_date,body.p_time,body.p_venue,body.p_meeting,body.p_place,body.p_expected,body.p_source_status,body.p_override_date,body.p_override_time,body.p_status,body.p_confirmed]]});
   calls.bm_pinto_my_club_summary_188=['select public.bm_pinto_my_club_summary_188() as data',[]];
   Object.assign(calls,{bm_pinto_my_club_summary_196:['select public.bm_pinto_my_club_summary_196() as data',[]],bm_pinto_account_profile_196:['select public.bm_pinto_account_profile_196() as data',[]],bm_pinto_account_membership_196:['select public.bm_pinto_account_membership_196() as data',[]],bm_pinto_save_account_profile_196:['select public.bm_pinto_save_account_profile_196($1,$2,$3,$4) as data',[body.p_name,body.p_phone,body.p_identifier??null,body.p_expected??0]]});
   calls.bm_pinto_campaign_settings_190=['select public.bm_pinto_campaign_settings_190() as data',[]];
   Object.assign(calls,{bm_pinto_admin_registration_page_189:['select public.bm_pinto_admin_registration_page_189($1::jsonb,$2,$3) as data',[JSON.stringify(body.p_filters||{}),body.p_page??1,body.p_limit??20]],bm_pinto_admin_registration_export_189:['select public.bm_pinto_admin_registration_export_189($1::jsonb) as data',[JSON.stringify(body.p_filters||{})]],bm_pinto_admin_member_page_189:['select public.bm_pinto_admin_member_page_189($1::jsonb,$2,$3) as data',[JSON.stringify(body.p_filters||{}),body.p_page??1,body.p_limit??20]],bm_pinto_admin_validate_member_189:['select public.bm_pinto_admin_validate_member_189($1) as data',[body.p_id]],bm_pinto_admin_archive_member_189:['select public.bm_pinto_admin_archive_member_189($1,$2) as data',[body.p_id,body.p_archived]]});
   if(!calls[rpc])return send({code:'TEST_ONLY',message:'Funcion no incluida en el ensayo local'},400);
   const action=async()=>{try{await db.exec('begin');await db.query("select set_config('request.jwt.claim.sub',$1,true)",[demoAccount?.user.id||'']);await db.query("select set_config('request.jwt.claims',$1,true)",[JSON.stringify({sub:demoAccount?.user.id,email:demoAccount?.user.email})]);await db.exec('set local role '+(demoAccount?'authenticated':'anon'));const result=(await db.query(...calls[rpc])).rows[0].data;await db.exec('commit');send(result);}catch(e){await db.exec('rollback');send({code:e.code||'ERROR',message:e.message},400);}};
   serial=serial.then(action,action);await serial;return;
  }
  let filename=decodeURIComponent(url.pathname);if(filename==='/')filename='/index.html';if(!path.extname(filename))filename+='.html';const target=path.resolve(root,'.'+filename);if(!target.startsWith(root+path.sep)||filename.includes('..')||target.includes(path.sep+'.')||target.includes(path.sep+'node_modules'+path.sep)||target.includes(path.sep+'dev'+path.sep)||target.includes(path.sep+'sql'+path.sep)){res.writeHead(404);res.end();return;}
  let data=await fs.readFile(target);
  if(path.extname(filename)==='.html'&&!data.toString('utf8').includes('src="dev-guard.js"'))data=Buffer.from(data.toString('utf8').replace('<meta charset="utf-8">','<meta charset="utf-8"><script src="dev-guard.js"></script>'));
  const headers={'Content-Type':types[path.extname(target)]||'application/octet-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
  headers['Content-Security-Policy']="default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'";
  res.writeHead(200,headers);res.end(data);
 }catch(e){res.writeHead(e.code==='ENOENT'?404:400);res.end('No disponible en el entorno de pruebas.');}});
 server.listen(developmentPort,'127.0.0.1',()=>console.log('Pruebas aisladas: http://127.0.0.1:'+developmentPort+'/inscripciones | cuenta familia@example.test'));
 const stop=()=>server.close(async()=>{await db.close();if(sheetSource)await (await sheetSource).close();process.exit(0);});process.on('SIGINT',stop);process.on('SIGTERM',stop);
})().catch(e=>{console.error(e.message);process.exitCode=1;});
