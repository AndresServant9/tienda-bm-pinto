-- Preparación de campañas. No activa 2027/2028 ni cambia la temporada de equipos.
begin;
alter table bm_pinto.campaign_ui_control_190 add column if not exists registration_year integer references bm_pinto.campaign_rules_190(start_year);
update bm_pinto.campaign_ui_control_190 set registration_year=(select start_year from bm_pinto.campaign_release_state where singleton) where registration_year is null;
alter table bm_pinto.campaign_ui_control_190 alter column registration_year set not null;
create table if not exists bm_pinto.campaign_windows_191(
 start_year integer primary key references bm_pinto.campaign_rules_190(start_year),
 registration_ready boolean not null default false,
 membership_ready boolean not null default false,
 registration_enabled boolean not null default false,
 membership_enabled boolean not null default false,
 registration_from date,
 membership_from date not null,
 check(extract(year from membership_from)=start_year)
);
alter table bm_pinto.campaign_windows_191 enable row level security;
revoke all on bm_pinto.campaign_windows_191 from public,anon,authenticated;
insert into bm_pinto.campaign_windows_191(start_year,registration_ready,membership_ready,registration_enabled,membership_enabled,membership_from)
 select start_year,start_year=2026,start_year=2026,start_year=2026,start_year=2026,make_date(start_year,6,1) from bm_pinto.campaign_rules_190 on conflict do nothing;

create or replace function bm_pinto.campaign_today_191() returns date
language sql stable set search_path='' as $$select (now() at time zone 'Europe/Madrid')::date$$;
create or replace function bm_pinto.campaign_label_191(p_year integer) returns text
language sql immutable set search_path='' as $$select p_year::text||'/'||(p_year+1)::text$$;
create or replace function bm_pinto.campaign_year_191(p_kind text,p_require_open boolean default true) returns integer
language plpgsql stable set search_path='' as $$
declare y integer;w bm_pinto.campaign_windows_191;ready boolean;enabled boolean;opens date;today date:=bm_pinto.campaign_today_191();begin
 if p_kind not in('registration','membership') or p_kind is null or p_require_open is null then raise exception 'Campaña incorrecta' using errcode='22023';end if;
 select case when p_kind='registration' then registration_year else membership_year end into strict y from bm_pinto.campaign_ui_control_190 where singleton;
 select * into strict w from bm_pinto.campaign_windows_191 where start_year=y;
 ready:=case when p_kind='registration' then w.registration_ready else w.membership_ready end;
 enabled:=case when p_kind='registration' then w.registration_enabled else w.membership_enabled end;
 opens:=case when p_kind='registration' then w.registration_from else w.membership_from end;
 if not ready then raise exception 'La campaña % todavía no está preparada en el servidor',bm_pinto.campaign_label_191(y) using errcode='23514';end if;
 if p_require_open and (not enabled or (opens is not null and today<opens) or today>make_date(y+1,case when p_kind='registration' then 6 else 8 end,case when p_kind='registration' then 30 else 31 end)) then
  raise exception 'La campaña % todavía no está abierta o su plazo ha finalizado',bm_pinto.campaign_label_191(y) using errcode='23514';end if;
 return y;
end;$$;
create or replace function bm_pinto.campaign_is_open_191(p_kind text) returns boolean
language plpgsql stable set search_path='' as $$begin perform bm_pinto.campaign_year_191(p_kind,true);return true;exception when check_violation then return false;end;$$;
create or replace function bm_pinto.campaign_rules_191(p_kind text) returns jsonb
language sql stable set search_path='' as $$select rules from bm_pinto.campaign_rules_190 where start_year=bm_pinto.campaign_year_191(p_kind,false)$$;
create or replace function bm_pinto.membership_season_191() returns text
language sql stable set search_path='' as $$select bm_pinto.campaign_label_191(bm_pinto.campaign_year_191('membership',false))$$;
create or replace function bm_pinto.membership_request_year_191(p_id uuid) returns integer
language sql stable set search_path='' as $$select left(season,4)::integer from bm_pinto.membership_test_requests where id=p_id$$;

create or replace function public.bm_pinto_campaign_settings_190() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare y integer:=bm_pinto.campaign_year_191('registration',false);m integer:=bm_pinto.campaign_year_191('membership',false);begin
 return jsonb_build_object('version',190,'registrationYear',y,'membershipYear',m,
 'registrationRules',bm_pinto.campaign_rules_191('registration'),'membershipRules',bm_pinto.campaign_rules_191('membership'),
 'registrationOpen',bm_pinto.campaign_is_open_191('registration'),'membershipOpen',bm_pinto.campaign_is_open_191('membership'),
 'registrationOpensOn',(select registration_from from bm_pinto.campaign_windows_191 where start_year=y),
 'membershipOpensOn',(select membership_from from bm_pinto.campaign_windows_191 where start_year=m),
 'configuredYears',(select jsonb_agg(start_year order by start_year desc) from bm_pinto.campaign_rules_190));
end;$$;
create or replace function bm_pinto.membership_fee_190(p_season text default null) returns numeric
language plpgsql stable set search_path='' as $$declare y integer;fee numeric;begin
 y:=case when p_season is null then bm_pinto.campaign_year_191('membership',false) else left(p_season,4)::integer end;
 select (rules->>'membershipFee')::numeric into fee from bm_pinto.campaign_rules_190 where start_year=y;
 if fee is null then raise exception 'No está configurada la cuota de socio de %',bm_pinto.campaign_label_191(y);end if;
 return fee;
end;$$;
revoke all on function bm_pinto.campaign_today_191(),bm_pinto.campaign_label_191(integer),bm_pinto.campaign_year_191(text,boolean),bm_pinto.campaign_is_open_191(text),bm_pinto.campaign_rules_191(text),bm_pinto.membership_season_191(),bm_pinto.membership_request_year_191(uuid),bm_pinto.membership_fee_190(text) from public,anon,authenticated;
revoke all on function public.bm_pinto_campaign_settings_190() from public,anon,authenticated;
grant execute on function public.bm_pinto_campaign_settings_190() to anon,authenticated;
notify pgrst,'reload schema';
commit;
