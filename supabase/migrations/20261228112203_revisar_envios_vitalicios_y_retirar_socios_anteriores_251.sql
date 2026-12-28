set local lock_timeout='3s';
set local statement_timeout='25s';
do $$begin
if md5(pg_get_functiondef('public.bm_pinto_membership_test_card_recipient(uuid)'::regprocedure)) is distinct from '25aed01f650b1f3cb004401baf254e30' then raise exception 'Revisar public.bm_pinto_membership_test_card_recipient';end if;
if md5(pg_get_functiondef('public.bm_pinto_membership_test_card_name(uuid)'::regprocedure)) is distinct from 'e8d606ea61e6d25522b0354557ec6bd8' then raise exception 'Revisar public.bm_pinto_membership_test_card_name';end if;
if md5(pg_get_functiondef('public.bm_pinto_membership_card_routes()'::regprocedure)) is distinct from '29ecf6a3e2dc9591bca6f21c63237bc9' then raise exception 'Revisar public.bm_pinto_membership_card_routes';end if;
if md5(pg_get_functiondef('public.bm_pinto_find_membership_requests(text)'::regprocedure)) is distinct from '37f8f71e0d1d3f162b39b89d892d9061' then raise exception 'Revisar public.bm_pinto_find_membership_requests';end if;
if md5(pg_get_functiondef('bm_pinto.member_directory_237(text, text, text, integer)'::regprocedure)) is distinct from '779f04253ebfdf517b7ab5fbcbea7dc2' then raise exception 'Revisar bm_pinto.member_directory_237';end if;
if md5(pg_get_functiondef('public.bm_pinto_member_directory_237(text, text, text, integer)'::regprocedure)) is distinct from 'ffc360f415c8ea2576f39ae475ae7c2c' then raise exception 'Revisar public.bm_pinto_member_directory_237';end if;
end $$;
do $$begin if md5(pg_get_functiondef('bm_pinto.dispatch_lifetime_cards()'::regprocedure)) <> 'fbd876302ce49f5c34cad1f40a903d27' then raise exception 'Revisar versión de la tarea';end if;end$$;
CREATE OR REPLACE FUNCTION bm_pinto.dispatch_lifetime_cards()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare secret text;
begin
 if not pg_try_advisory_xact_lock(27082171) then return;end if;
 perform bm_pinto.sync_lifetime_memberships();
 -- Un envío interrumpido podría haber llegado. Exigir revisión sin reintento automático.
 update bm_pinto.lifetime_card_deliveries
 set state='uncertain',last_error='Revisar envío interrumpido'
 where state='sending' and attempted_at < now()-interval '10 minutes';
 if not exists(select 1 from bm_pinto.lifetime_card_deliveries where state='pending' or
  (state='failed' and attempts<3 and attempted_at<now()-interval '1 day')) then return;end if;
 select decrypted_secret into strict secret from vault.decrypted_secrets where name='registration_reminder_cron_secret';
 if length(secret)<32 then raise exception 'Secreto de programación no válido';end if;
 perform net.http_post(url:='https://dfwnzfznhnkcqrdcydnx.supabase.co/functions/v1/enviar-carne-vitalicio',
  headers:=jsonb_build_object('Content-Type','application/json','x-reminder-cron-secret',secret),
  body:='{}'::jsonb,timeout_milliseconds:=60000);
end;$function$
;
do $$declare c uuid;t text;initial jsonb; a uuid; b uuid; r jsonb:='{}'; health jsonb;begin
select id into a from auth.users u where u.email_confirmed_at is not null and exists(select from bm_pinto.club_admins where user_id=u.id) order by id limit 1;
select id into b from auth.users u where u.email_confirmed_at is not null and not exists(select from bm_pinto.club_admins where user_id=u.id) and exists(select from bm_pinto.orders o where lower(trim(o.email))=lower(trim(u.email))) order by id limit 1;

perform set_config('audit.member_season',bm_pinto.membership_season_191(),true);
for phase in 1..2 loop
 if phase=2 then
drop function public.bm_pinto_member_directory_237(text, text, text, integer) restrict;drop function bm_pinto.member_directory_237(text, text, text, integer) restrict;drop function public.bm_pinto_find_membership_requests(text) restrict;drop function public.bm_pinto_membership_card_routes() restrict;drop function public.bm_pinto_membership_test_card_name(uuid) restrict;drop function public.bm_pinto_membership_test_card_recipient(uuid) restrict;
 end if;
 if a is null or b is null then raise exception 'Sin usuarios para verificar'; end if;
 r:='{}';
 perform set_config('request.jwt.claim.sub','',true),set_config('request.jwt.claims','{}',true);
 reset role;
set local role anon;
r:=r||jsonb_build_object('0',(select md5(coalesce(jsonb_agg(to_jsonb(z) order by to_jsonb(z)::text)::text,'[]')) from public.bm_pinto_campaign_settings_190() z));
r:=r||jsonb_build_object('1',(select md5(coalesce(jsonb_agg(to_jsonb(z) order by to_jsonb(z)::text)::text,'[]')) from public.bm_pinto_checkout_live() z));
reset role;
perform set_config('request.jwt.claim.sub',id::text,true),set_config('request.jwt.claims',jsonb_build_object('sub',id::text,'email',email,'role','authenticated')::text,true) from auth.users where id=a;
set local role authenticated;
r:=r||jsonb_build_object('vote',md5(public.bm_pinto_member_directory_238(current_setting('audit.member_season'),'','vote',1,true)::text),'life',md5(public.bm_pinto_member_directory_238(current_setting('audit.member_season'),'','lifetime',1,false)::text));
health:=public.bm_pinto_system_health_246();r:=r||jsonb_build_object('jobs',(select bool_and((z->>'active')::boolean and z->>'status'='succeeded' and not (z->>'stale')::boolean) from jsonb_array_elements(health->'jobs')z),'missing',(select sum((z->>'missing')::int) from jsonb_array_elements(health->'files')z));
r:=r||jsonb_build_object('2',(select md5(coalesce(jsonb_agg(to_jsonb(z) order by to_jsonb(z)::text)::text,'[]')) from public.bm_pinto_player_data_options_205() z));
r:=r||jsonb_build_object('3',(select md5(coalesce(jsonb_agg(to_jsonb(z) order by to_jsonb(z)::text)::text,'[]')) from public.bm_pinto_admin_registration_page_189() z));
r:=r||jsonb_build_object('4',(select md5(coalesce(jsonb_agg(to_jsonb(z) order by to_jsonb(z)::text)::text,'[]')) from public.bm_pinto_admin_member_page_189() z));
r:=r||jsonb_build_object('5',(select md5(coalesce(jsonb_agg(to_jsonb(z) order by to_jsonb(z)::text)::text,'[]')) from public.bm_pinto_coach_teams_182() z));
r:=r||jsonb_build_object('6',(select md5(coalesce(jsonb_agg(to_jsonb(z) order by to_jsonb(z)::text)::text,'[]')) from public.bm_pinto_member_directory_238() z));
r:=r||jsonb_build_object('7',(select md5(coalesce(jsonb_agg(to_jsonb(z) order by to_jsonb(z)::text)::text,'[]')) from public.bm_pinto_admin_role_accounts_204() z));
r:=r||jsonb_build_object('8',(select md5(coalesce(jsonb_agg(to_jsonb(z) order by to_jsonb(z)::text)::text,'[]')) from public.bm_pinto_archivo_panel_247() z));
r:=r||jsonb_build_object('9',(select md5(coalesce(jsonb_agg(to_jsonb(z) order by to_jsonb(z)::text)::text,'[]')) from public.bm_pinto_admin_registration_history() z));
r:=r||jsonb_build_object('10',(select md5(coalesce(jsonb_agg(to_jsonb(z) order by to_jsonb(z)::text)::text,'[]')) from public.bm_pinto_my_club_roles() z));
r:=r||jsonb_build_object('11',(select md5(coalesce(jsonb_agg(to_jsonb(z) order by to_jsonb(z)::text)::text,'[]')) from public.bm_pinto_latest_registration_reminders() z));
reset role;
perform set_config('request.jwt.claim.sub',id::text,true),set_config('request.jwt.claims',jsonb_build_object('sub',id::text,'email',email,'role','authenticated')::text,true) from auth.users where id=b;
set local role authenticated;
r:=r||jsonb_build_object('12',(select md5(coalesce(jsonb_agg(to_jsonb(z) order by to_jsonb(z)::text)::text,'[]')) from public.bm_pinto_my_orders() z));
r:=r||jsonb_build_object('13',(select md5(coalesce(jsonb_agg(to_jsonb(z) order by to_jsonb(z)::text)::text,'[]')) from public.bm_pinto_my_club_summary_196() z));
r:=r||jsonb_build_object('14',(select md5(coalesce(jsonb_agg(to_jsonb(z) order by to_jsonb(z)::text)::text,'[]')) from public.bm_pinto_my_registration_tests() z));
r:=r||jsonb_build_object('15',(select md5(coalesce(jsonb_agg(to_jsonb(z) order by to_jsonb(z)::text)::text,'[]')) from public.bm_pinto_my_membership_requests() z));
r:=r||jsonb_build_object('16',(select md5(coalesce(jsonb_agg(to_jsonb(z) order by to_jsonb(z)::text)::text,'[]')) from public.bm_pinto_my_registration_history() z));
r:=r||jsonb_build_object('17',(select md5(coalesce(jsonb_agg(to_jsonb(z) order by to_jsonb(z)::text)::text,'[]')) from public.bm_pinto_account_membership_196() z));
r:=r||jsonb_build_object('18',(select md5(coalesce(jsonb_agg(to_jsonb(z) order by to_jsonb(z)::text)::text,'[]')) from public.bm_pinto_my_club_roles() z));
r:=r||jsonb_build_object('19',(select md5(coalesce(jsonb_agg(to_jsonb(z) order by to_jsonb(z)::text)::text,'[]')) from public.bm_pinto_archivo_estados_247() z));
begin perform public.bm_pinto_archivo_panel_247();raise exception 'unexpected access';exception when insufficient_privilege then r:=r||jsonb_build_object('20','denied');end;
begin perform public.bm_pinto_player_data_options_205();raise exception 'unexpected access';exception when insufficient_privilege then r:=r||jsonb_build_object('21','denied');end;
begin perform public.bm_pinto_member_directory_238();raise exception 'unexpected access';exception when insufficient_privilege then r:=r||jsonb_build_object('22','denied');end;
reset role;

reset role;
select u.id into strict c from auth.users u join bm_pinto.coach_accounts ca on ca.user_id=u.id and ca.active
where u.email_confirmed_at is not null and not exists(select from bm_pinto.club_admins where user_id=u.id)
and exists(select from bm_pinto.stats_team_readers_224 sr join bm_pinto.coach_roster_182 br on br.team_key=sr.team where sr.reader_id=u.id and sr.season=(select start_year from bm_pinto.campaign_release_state where singleton))
order by u.id limit 1;
perform set_config('request.jwt.claim.sub',id::text,true),set_config('request.jwt.claims',jsonb_build_object('sub',id::text,'email',email,'role','authenticated')::text,true) from auth.users where id=c;
set local role authenticated;
t:=public.bm_pinto_coach_teams_182()#>>'{teams,0,key}';
if t is null then raise exception 'Sin equipo';end if;
r:=r||jsonb_build_object('team',t,'roster',md5(public.bm_pinto_coach_roster_182(t,0,20)::text),
'training',md5(public.bm_pinto_coach_attendance_session_182(t,current_date,'training')::text),
'match',md5(public.bm_pinto_coach_attendance_session_182(t,current_date,'match')::text),
'history',md5(public.bm_pinto_coach_session_history_182(t,current_date,'all',false)::text));
reset role;
 if phase=1 then initial:=r; elsif initial is distinct from r then raise exception 'Revisar consultas y permisos';end if;
end loop;
end $$;

select set_config('request.jwt.claim.sub','',true),set_config('request.jwt.claims','{}',true);
notify pgrst,'reload schema';
