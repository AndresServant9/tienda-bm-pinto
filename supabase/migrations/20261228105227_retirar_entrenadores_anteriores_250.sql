set local lock_timeout='3s';
set local statement_timeout='25s';
do $$begin
if md5(pg_get_functiondef('public.bm_pinto_admin_coach_accounts(text,text,integer,integer)'::regprocedure)) is distinct from 'ae8306ddd39aab40dd2ddc5363451be2' then raise exception 'Definición distinta';end if;
if md5(pg_get_functiondef('public.bm_pinto_coach_attendance_day(text,date)'::regprocedure)) is distinct from '9a3c1443ea00291bc51a42ccc721a9b1' then raise exception 'Definición distinta';end if;
if md5(pg_get_functiondef('public.bm_pinto_coach_attendance_history(text,date)'::regprocedure)) is distinct from '34abf8b1090a37c1207001e89ed20329' then raise exception 'Definición distinta';end if;
if md5(pg_get_functiondef('public.bm_pinto_coach_roster(text,integer,integer)'::regprocedure)) is distinct from '46342c194f655ff5b4ac84e437a0c5ba' then raise exception 'Definición distinta';end if;
if md5(pg_get_functiondef('public.bm_pinto_coach_save_attendance(text,date,integer,jsonb)'::regprocedure)) is distinct from '32f50b2eb767356856bcb0b9f22b3c9d' then raise exception 'Definición distinta';end if;
if md5(pg_get_functiondef('public.bm_pinto_coach_save_session_182(text,date,text,integer,jsonb)'::regprocedure)) is distinct from '810707d57283f812afdc8d150d9a7a7f' then raise exception 'Definición distinta';end if;
if md5(pg_get_functiondef('public.bm_pinto_coach_teams()'::regprocedure)) is distinct from 'f89e3b50ef805e07901781d07d46b201' then raise exception 'Definición distinta';end if;
end $$;
do $$declare c uuid;t text;initial jsonb; a uuid; b uuid; r jsonb:='{}'; health jsonb;begin
select id into a from auth.users u where u.email_confirmed_at is not null and exists(select from bm_pinto.club_admins where user_id=u.id) order by id limit 1;
select id into b from auth.users u where u.email_confirmed_at is not null and not exists(select from bm_pinto.club_admins where user_id=u.id) and exists(select from bm_pinto.orders o where lower(trim(o.email))=lower(trim(u.email))) order by id limit 1;

for phase in 1..2 loop
 if phase=2 then
drop function public.bm_pinto_admin_coach_accounts(text,text,integer,integer) restrict;
drop function public.bm_pinto_coach_attendance_day(text,date) restrict;
drop function public.bm_pinto_coach_attendance_history(text,date) restrict;
drop function public.bm_pinto_coach_roster(text,integer,integer) restrict;
drop function public.bm_pinto_coach_save_attendance(text,date,integer,jsonb) restrict;
drop function public.bm_pinto_coach_save_session_182(text,date,text,integer,jsonb) restrict;
drop function public.bm_pinto_coach_teams() restrict;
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
