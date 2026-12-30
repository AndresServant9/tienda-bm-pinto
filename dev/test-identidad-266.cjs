const {PGlite}=require('@electric-sql/pglite');
const fs=require('node:fs'),assert=require('node:assert/strict');
const db=new PGlite();
const sql=async s=>(await db.query(s)).rows[0]?.v;
async function test(){
 await db.exec(`
 create role anon;create role authenticated;create role service_role;
 create schema bm_pinto;create schema auth;
 create table auth.users(id uuid,email text,email_confirmed_at timestamptz);
 create function auth.uid() returns uuid language sql as $$select nullif(current_setting('app.actor',true),'')::uuid$$;
 create function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('email','a@example.test')$$;
 create table bm_pinto.family_accounts(family_id int,user_id uuid);
 create table bm_pinto.family_contacts(family_id int,account_id uuid,identifier_hash text,email text,confirmed boolean);
 create table bm_pinto.membership_people_164(season text,identifier_hash text,email text);
 create table bm_pinto.campaign_release_state(singleton boolean,start_year int);
 insert into bm_pinto.campaign_release_state values(true,2026);
 create function bm_pinto.key_253(text) returns text language sql as $$select $1$$;
 create function bm_pinto.membership_season_191() returns text language sql as $$select '2026'$$;
 create function bm_pinto.campaign_label_191(int) returns text language sql as $$select $1::text$$;
 create function bm_pinto.campaign_year_191(text,boolean) returns int language sql as $$select 2026$$;
 create function bm_pinto.renewal_profile_for_192(text,int) returns jsonb language sql as $$select jsonb_build_object('email',email) from bm_pinto.membership_people_164 where identifier_hash=$1$$;
 create function bm_pinto.active_253(text,text) returns boolean language sql as $$select $1 is not null$$;
 create function bm_pinto.used_253(text,text) returns boolean language sql as $$select false$$;
 create function bm_pinto.member_matches_for_192(text,int) returns boolean language sql as $$select true$$;
 create function bm_pinto.member_matches(text) returns boolean language sql as $$select true$$;
 create function public.bm_pinto_check_public_member(normalized text) returns boolean language plpgsql security definer as $$
 begin return bm_pinto.member_matches_for_192(normalized,2026);end $$;
 create function bm_pinto.submit_registration_without_dorsals_140(uuid,jsonb,text,detail jsonb) returns boolean language plpgsql as $$
 declare valid_member boolean;begin valid_member:=bm_pinto.member_matches_for_192(detail->>'playerId',2026);return valid_member;end $$;
 create function public.bm_pinto_guest_test_member(text,normalized text) returns boolean language plpgsql security definer as $$
 begin return true and bm_pinto.member_matches(normalized);end $$;
 create function public.bm_pinto_create_guest_test_order(text,payload jsonb) returns jsonb language plpgsql security definer as $$
 declare link record;begin select null::jsonb as result into link;if link.result is not null then return link.result; end if;return '{}';end $$;
 create function public.bm_pinto_check_membership_test_renewal(text) returns boolean language sql as $$select true$$;
 create function public.bm_pinto_check_membership_renewal_192(p_identifier text) returns jsonb language plpgsql security definer as $$
 begin if not public.bm_pinto_check_membership_test_renewal(p_identifier) then return '{}';end if;return '{"eligible":true}';end $$;
 create function public.bm_pinto_prepare_membership_quote(uuid,text,text) returns jsonb language sql as $$select '{}'::jsonb$$;
 create function public.bm_pinto_submit_membership_test() returns text language sql as $$select 'ok'$$;
 create function public.bm_pinto_submit_membership_request(uuid,p_identifier text,p_kind text,jsonb,text,jsonb) returns text language plpgsql as $$
 declare reference text;begin reference:=public.bm_pinto_submit_membership_test();return reference;end $$;
 insert into auth.users values ('00000000-0000-0000-0000-000000000001','a@example.test',now()),('00000000-0000-0000-0000-000000000002','b@example.test',now());
 insert into bm_pinto.membership_people_164 values('2026','A','a@example.test'),('2026','B','b@example.test');
 `);
 await db.exec(fs.readFileSync(require.resolve('../supabase/migrations/20261230152752_identidad_socios_266.sql'),'utf8'));
 const denied=e=>e.code==='42501';
 await db.exec("set role anon");
 await assert.rejects(sql("select bm_pinto_guest_test_member('x','A')"),denied);
 await assert.rejects(sql("select bm_pinto_check_public_member('A')"),denied);
 await assert.rejects(sql("select bm_pinto_prepare_membership_quote(null,'A','a@example.test')"),denied);
 await assert.rejects(sql("select bm_pinto_create_guest_test_order('x','{\"member_dni\":\"A\"}')"),denied);
 await sql("select bm_pinto_create_guest_test_order('x','{}')");
 await db.exec('reset role');
 const issue=doc=>sql("select bm_pinto_issue_signup_266('"+doc+"@example.test','"+doc+"','12345678') v");
 const verify=(id,code)=>sql("select bm_pinto_verify_signup_266('"+id+"','"+code+"') v");
 const id=await issue('C'),locked=await issue('D');
 assert.equal(await issue('C'),null);
 await db.exec('set role anon');
 for(let i=0;i<5;i++)assert.equal(await verify(locked,'00000000'),null);
 assert.equal(await verify(locked,'12345678'),null);
 const proof=await verify(id,'12345678');assert.ok(proof);
 assert.equal(await verify(id,'12345678'),null);
 await sql("select bm_pinto_prepare_membership_quote(null,'C','c@example.test','"+proof+"')");
 await assert.rejects(sql("select bm_pinto_prepare_membership_quote(null,'A','c@example.test','"+proof+"')"),denied);
 await assert.rejects(sql("select bm_pinto_prepare_membership_quote(null,'C','a@example.test','"+proof+"')"),denied);
 await db.exec("reset role;set app.actor='00000000-0000-0000-0000-000000000001';set role authenticated");
 for(const [doc,ok] of [['A',true],['B',false],['unknown',false]]){
   assert.equal(await sql("select bm_pinto_guest_test_member('x','"+doc+"') v"),ok);
   assert.equal(await sql("select bm_pinto_check_public_member('"+doc+"') v"),ok);
   assert.equal((await sql("select bm_pinto_check_membership_renewal_192('"+doc+"') v")).eligible,ok);
 }
 await assert.rejects(sql("select bm_pinto_create_guest_test_order('x','{\"member_dni\":\"B\"}')"),denied);
 await assert.rejects(sql("select bm_pinto_submit_membership_request(null,'B','renew','{}',null,'{}')"),denied);
 await db.exec('reset role');
 assert.equal(await sql("select bm_pinto.allowance_253('A','B',2026) v"),1);
 await db.exec("insert into bm_pinto.family_accounts select 1,id from auth.users;insert into bm_pinto.family_contacts select 1,id,'B',email,true from auth.users where email='b@example.test'");
 assert.equal(await sql("select bm_pinto.allowance_253('A','B',2026) v"),12);
 await db.exec("update auth.users set email_confirmed_at=null");
 await assert.rejects(sql("select bm_pinto_check_public_member('A')"),denied);
 console.log('PASS 266 acceso, compra invitada, doble responsable confirmado, renovación y código de alta');
}
test().catch(e=>{console.error(e.message,e.where);process.exitCode=1}).finally(()=>db.close());

