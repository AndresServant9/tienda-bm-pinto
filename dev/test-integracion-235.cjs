'use strict';
// Dos instalaciones sintéticas. No necesita Docker, credenciales ni datos del club.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {createDatabase}=require('./database.cjs');
const {createCampaignDatabase}=require('./campaign-database-192.cjs');
const {seedPlayers205}=require('./players-fixtures-205.cjs');
const read=f=>fs.readFileSync(path.resolve(__dirname,'..',f),'utf8');
const playersSQL=read('supabase/migrations/20261225194113_rendimiento_jugadores_234.sql');
const membersSQL=read('supabase/migrations/20261225194120_rendimiento_panel_socios_235.sql');
const admin='14000000-0000-4000-8000-000000000003';
const family='14000000-0000-4000-8000-000000000001';
const manager='23500000-0000-4000-8000-000000000001';
const rows=async(db,s,p=[])=>(await db.query(s,p)).rows;
const scalar=async(db,s,p=[])=>Object.values((await rows(db,s,p))[0])[0];
async function actor(db,id){
 await db.exec('reset role');
 await rows(db,"select set_config('request.jwt.claim.sub',id::text,false),set_config('request.jwt.claims',jsonb_build_object('sub',id,'email',email)::text,false) from auth.users where id=$1",[id]);
 await db.exec('set role authenticated');
}
async function players(){
 const db=await createDatabase(undefined,{players205:true,performance187:true});
 try {
  await seedPlayers205(db);
  await rows(db,"insert into auth.users(id,email,email_confirmed_at) values($1,'gestion235@example.test',now())",[manager]);
  await rows(db,'insert into bm_pinto.staff_accounts_204(user_id,management,updated_by) values($1,true,$2)',[manager,admin]);
  await db.exec(read('sql/214-bajas-jugadores.sql'));
  await db.exec(read('sql/218-editar-jugadores.sql'));
  await db.exec(`create table if not exists bm_pinto.registration_reminder_dispatch_runs(id bigint primary key,invoked_at timestamptz not null);
   update bm_pinto.registration_history set profile=profile||'{"playerDocument":"00000000T"}'::jsonb where source_row=2052;`);
  const dump=()=>rows(db,'select * from bm_pinto.player_data_source_205 order by season,key');
  const list=()=>scalar(db,"select public.bm_pinto_player_data_205($1::jsonb)",[JSON.stringify({season:'2026/2027',query:'205'})]);
  const options=()=>scalar(db,'select public.bm_pinto_player_data_options_205()');
  const before=await dump();
  assert.ok(before.some(r=>r.player_document==='00000000T'));
  await actor(db,admin);
  const expectedList=await list(),expectedOptions=await options();
  await db.exec('reset role');
  await db.exec(playersSQL);
  await db.exec(playersSQL);
  assert.deepEqual(await dump(),before);
  assert.equal(await scalar(db,"select reloptions @> array['security_invoker=true'] from pg_class where oid='bm_pinto.player_data_source_205'::regclass"),true);
  assert.equal(await scalar(db,"select indisvalid from pg_index where indexrelid='bm_pinto.registration_reminder_invoked_at_idx'::regclass"),true);
  for(const id of [admin,manager]){
   await actor(db,id);
   assert.deepEqual(await options(),expectedOptions);
   assert.deepEqual(await list(),expectedList);
  }
  await actor(db,family);
  for(const action of [list,options,dump])await assert.rejects(action,e=>e.code==='42501');
  console.log('PASS 234: fichas, opciones, documento de archivo, permisos e índice.');
 }finally{await db.close();}
}
async function members(){
 const db=await createCampaignDatabase({admin194:true});
 try{
  const path194='sql/194-administracion-temporadas.sql';
  await rows(db,"insert into auth.users(id,email,email_confirmed_at) values($1,'admin@example.test',now()),($2,'familia@example.test',now())",[admin,family]);
  const page=(filters={},n=1)=>scalar(db,'select public.bm_pinto_admin_member_page_189($1,$2,5)',[JSON.stringify(filters),n]);
  await db.exec(`insert into bm_pinto.membership_test_requests(id,season,identifier_hash,kind,profile,receipt,mime,received_at,awaiting_receipt,fixed_general_fee,is_campaign,automatic_discount)
   select gen_random_uuid(),'2026/2027',lpad(i::text,64,'a'),case when i%2=0 then 'new' else 'renew' end,
   jsonb_build_object('fullName','Prueba socio '||i,'email','demo'||i||'@example.test'),'','application/pdf',now()-interval '1 hour'*(i/2),i%3=0,true,true,false
   from generate_series(1,21) i;`);
  const capture=async()=> {
   await actor(db,admin);
   const full=await page({season:'2026'});
   assert.ok(full.total>=21);
   const result=[full,await page({season:'2026'},2),await page({query:'Prueba socio 1',season:'2026'}),await page({kind:'renew',state:'awaiting',season:'2026'}),await page({season:'2027'})];
   await db.exec('reset role');
   return result;
  };
  const expected=await capture();
  await db.exec(membersSQL);
  await db.exec(membersSQL);
  assert.deepEqual(await capture(),expected);
  // Al repetir el historial completo, la 194 verifica la huella registrada.
  await db.exec(read(path194));
  await db.exec(membersSQL);
  assert.deepEqual(await capture(),expected);
  await actor(db,family);
  await assert.rejects(()=>page(),e=>e.code==='42501');
  console.log('PASS 235: filtros, páginas, temporadas, permisos y repetición 194/235.');
 }finally{await db.close();}
}
(async()=>{await players();await members();})().catch(e=>{console.error(e.message,e.code,e.where);process.exitCode=1;});
