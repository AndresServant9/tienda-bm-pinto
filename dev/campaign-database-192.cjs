'use strict';
const fs=require('node:fs'),path=require('node:path'),{PGlite}=require('@electric-sql/pglite');
const root=path.resolve(__dirname,'..'),read=name=>fs.readFileSync(path.join(root,name),'utf8');
async function createCampaignDatabase(options={}){const db=new PGlite();try{
 await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create schema bm_pinto;set check_function_bodies=false;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,banned_until timestamptz,raw_user_meta_data jsonb default '{}');create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;create function auth.role() returns text language sql stable as $$select current_user::text$$;create function public.bm_pinto_is_admin() returns boolean language sql stable as $$select auth.uid()='14000000-0000-4000-8000-000000000003'::uuid$$;");
 await db.exec("create function bm_pinto.normalize_member_id(identifier text) returns text language sql immutable as $$select upper(regexp_replace(coalesce(identifier,''),'[[:space:].-]','','g'))$$;");
 await db.exec(read('dev/fixtures/campaign-schema-192.sql'));
 await db.exec("insert into bm_pinto.campaign_release_state(singleton,start_year) values(true,2026);create function public.bm_pinto_submit_registration_test_details(uuid,jsonb,text,jsonb) returns text language sql as $$select 'unused-fixture'::text$$;");
 await db.exec(read('sql/140-dorsales.sql'));
 await db.exec(read('sql/160-familias-y-fichas.sql'));
 await db.exec(read('dev/fixtures/campaign-before-192.sql').replace(/\r\n/g,'\n'));
 await db.exec(read('dev/fixtures/campaign-grants-192.sql'));
 await db.exec(read('sql/189-panel-paginado.sql'));
 await db.exec(read('sql/190-temporada-compartida.sql'));
 await db.exec(read('sql/191-campanas-independientes.sql'));
 await db.exec(read('sql/192-reglas-campana.sql'));
 if(options.cards193||options.admin194)await db.exec(read('sql/193-carnes-por-campana.sql'));
 if(options.admin194){
  await db.exec("create schema storage;create table storage.objects(bucket_id text,name text);insert into storage.objects values('bm-pinto-plantillas-socios','plantilla-carne-socio-2026-oficial.pdf'),('bm-pinto-plantillas-socios','plantilla-carne-socio-2027-oficial.pdf');");
  await db.exec(read('sql/194-administracion-temporadas.sql'));
 }
 await db.exec("create trigger assign_membership_campaign before insert on bm_pinto.membership_test_requests for each row execute function bm_pinto.assign_membership_campaign();create trigger queue_approved_membership_card after update of approved_at on bm_pinto.membership_test_requests for each row execute function bm_pinto.queue_approved_membership_card();");
 await db.exec("create trigger guard_player_season_167 before insert on bm_pinto.family_registration_players for each row execute function bm_pinto.guard_player_season_167();");
 return db;
 }catch(error){await db.close();throw error;}}
module.exports={createCampaignDatabase};
