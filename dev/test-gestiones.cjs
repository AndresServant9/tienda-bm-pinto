'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createDatabase}=require('./database.cjs');
(async()=>{const db=await createDatabase();try{
 await db.exec("alter table auth.users add column if not exists raw_user_meta_data jsonb default '{}';alter table bm_pinto.membership_test_requests add column if not exists is_campaign boolean default false;");
 await db.exec(fs.readFileSync(path.join(__dirname,'../sql/167-gestiones-del-club.sql'),'utf8'));await require('./seed-family.cjs').seedDemoFamily(db);
 const q=async(sql,args=[])=>(await db.query(sql,args)).rows,user=async id=>q("select set_config('request.jwt.claim.sub',$1,false)",[id||'']);const family='14000000-0000-4000-8000-000000000001',other='14000000-0000-4000-8000-000000000002',admin='14000000-0000-4000-8000-000000000003';
 await user(family);const pid=(await q('select id from bm_pinto.family_players order by full_name limit 1'))[0].id;
 assert.equal((await q('select public.bm_pinto_notice_reads($1,true) data',['member:test']))[0].data.includes('member:test'),true);await user(other);assert.deepEqual((await q('select public.bm_pinto_notice_reads() data'))[0].data,[]);
 await assert.rejects(q('select public.bm_pinto_player_activity($1)',[pid]),e=>e.code==='42501');await assert.rejects(q('select public.bm_pinto_player_renewal_context($1)',[pid]),e=>e.code==='42501');await assert.rejects(q('select public.bm_pinto_identity_cases()'),e=>e.code==='42501');
 await user(family);assert.ok(Array.isArray((await q('select public.bm_pinto_player_activity($1) data',[pid]))[0].data));assert.ok((await q('select public.bm_pinto_player_renewal_context($1) data',[pid]))[0].data.season);
 const card='16000000-0000-4000-8000-000000000003';await assert.rejects(q('select public.bm_pinto_member_card_for_download($1)',[card]),e=>e.code==='42501');await q('update bm_pinto.membership_test_requests set is_campaign=true where id=$1',[card]);assert.equal((await q('select public.bm_pinto_member_card_for_download($1) data',[card]))[0].data.valid_until,'2027-08-31');await user(other);await assert.rejects(q('select public.bm_pinto_member_card_for_download($1)',[card]),e=>e.code==='42501');
 await user(admin);assert.ok(Array.isArray((await q('select public.bm_pinto_identity_cases() data'))[0].data));await assert.rejects(q('select public.bm_pinto_player_renewal_context($1)',[pid]),e=>e.code==='42501','admin ajeno no renueva un menor dentro de su propia familia');
 await user(null);await assert.rejects(q('select public.bm_pinto_notice_reads()'),e=>e.code==='42501');await db.exec(fs.readFileSync(path.join(__dirname,'../sql/167-gestiones-del-club.sql'),'utf8'));
 console.log('PASS: SQL reejecutable; avisos separados por cuenta, historial y renovación protegidos, carné solo validado y de campaña, cuenta ajena/anon y administrador sin familia bloqueados.');
}finally{await db.close();}})().catch(e=>{console.error(e.code,e.message);process.exitCode=1;});
