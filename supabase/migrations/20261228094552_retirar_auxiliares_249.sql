set local lock_timeout='3s';
set local statement_timeout='25s';
do $$begin
 if md5(pg_get_functiondef('bm_pinto.require_admin()'::regprocedure)) is distinct from 'b108a429d58d91eb084c155ecd0b66a9'
 or md5(pg_get_functiondef('bm_pinto.membership_request_year_191(uuid)'::regprocedure)) is distinct from '50b234958064c0fae9a66b0c191f75c4' then raise exception 'Revisar definiciones';end if;
end $$;
do $$declare initial jsonb; a uuid; b uuid; r jsonb:='{}'; health jsonb;begin
select id into a from auth.users u where u.email_confirmed_at is not null and exists(select from bm_pinto.club_admins where user_id=u.id) order by id limit 1;
select id into b from auth.users u where u.email_confirmed_at is not null and not exists(select from bm_pinto.club_admins where user_id=u.id) and exists(select from bm_pinto.orders o where lower(trim(o.email))=lower(trim(u.email))) order by id limit 1;

for phase in 1..2 loop
 if phase=2 then
  drop function bm_pinto.require_admin() restrict;
  drop function bm_pinto.membership_request_year_191(uuid) restrict;
 end if;
 if a is null or b is null then continue; end if;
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
 if phase=1 then initial:=r; elsif initial is distinct from r then raise exception 'Revisar consultas y permisos';end if;
end loop;
end $$;
