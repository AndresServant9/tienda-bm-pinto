-- Configuración pública de formularios; cambios de campaña siempre explícitos.
begin;
create table if not exists bm_pinto.campaign_rules_190(start_year integer primary key check(start_year between 2000 and 2100),rules jsonb not null check(jsonb_typeof(rules)='object'));
create table if not exists bm_pinto.campaign_ui_control_190(singleton boolean primary key check(singleton),membership_year integer not null references bm_pinto.campaign_rules_190(start_year),membership_backend_year integer not null default 2026,registration_backend_year integer not null default 2026);
alter table bm_pinto.campaign_rules_190 enable row level security;
alter table bm_pinto.campaign_ui_control_190 enable row level security;
revoke all on bm_pinto.campaign_rules_190,bm_pinto.campaign_ui_control_190 from public,anon,authenticated;
insert into bm_pinto.campaign_rules_190(start_year,rules) select y,'{"membershipFee":35,"memberDiscount":10,"siblingDiscount":10,"laterDiscountCap":20,"paymentDates":["07-01","09-15","12-24"],"prorationStart":"12-01","prorationShares":{"1":7,"2":6,"3":5,"4":4,"5":3,"6":2,"12":8},"prorationDivisor":10,"federationChildCents":6516,"federationSeniorCents":18760,"categories":[{"birthOffset":7,"name":"Prebenjamín","federated":false,"installments":[80,150,150]},{"birthOffset":9,"name":"Benjamín","federated":false,"installments":[80,150,150]},{"birthOffset":11,"name":"Alevín","federated":true,"installments":[80,200,160]},{"birthOffset":13,"name":"Infantil","federated":true,"installments":[80,200,160]},{"birthOffset":15,"name":"Cadete","federated":true,"installments":[80,200,160]},{"birthOffset":17,"name":"Juvenil","federated":true,"installments":[80,200,160]},{"birthOffset":null,"name":"Sénior","federated":true,"installments":[80,200,160]}]}'::jsonb from (values(2026),(2027)) years(y) on conflict do nothing;
insert into bm_pinto.campaign_ui_control_190(singleton,membership_year) values(true,2026) on conflict do nothing;

create or replace function bm_pinto.membership_fee_190(p_season text default null) returns numeric
language plpgsql stable set search_path='' as $$declare y integer;b integer;fee numeric;begin
 if p_season is null then
  select membership_year,membership_backend_year into strict y,b from bm_pinto.campaign_ui_control_190 where singleton;
  if y<>b then raise exception 'La campaña de socios todavía no está activada en el servidor';end if;
 else y:=left(p_season,4)::integer;end if;
 select (rules->>'membershipFee')::numeric into fee from bm_pinto.campaign_rules_190 where start_year=y;
 return coalesce(fee,35::numeric);
end;$$;
create or replace function public.bm_pinto_campaign_settings_190() returns jsonb
language plpgsql stable security definer set search_path='' as $$declare y integer;m integer;r jsonb;mr jsonb;begin
 select start_year into strict y from bm_pinto.campaign_release_state where singleton;
 select membership_year into strict m from bm_pinto.campaign_ui_control_190 where singleton;
 if y<>(select registration_backend_year from bm_pinto.campaign_ui_control_190 where singleton) then raise exception 'La campaña deportiva todavía no está activada en el servidor';end if;
 if m<>(select membership_backend_year from bm_pinto.campaign_ui_control_190 where singleton) then raise exception 'La campaña de socios todavía no está activada en el servidor';end if;
 select rules into strict r from bm_pinto.campaign_rules_190 where start_year=y;
 select rules into strict mr from bm_pinto.campaign_rules_190 where start_year=m;
 return jsonb_build_object('version',190,'registrationYear',y,'membershipYear',m,'registrationRules',r,'membershipRules',mr);
end;$$;
revoke all on function bm_pinto.membership_fee_190(text) from public,anon,authenticated;
revoke all on function public.bm_pinto_campaign_settings_190() from public,anon,authenticated;
grant execute on function public.bm_pinto_campaign_settings_190() to anon,authenticated;

-- Las fechas de una inscripción pertenecen a su campaña, no a la campaña que
-- esté abierta cuando se consulte más adelante. Los importes siguen guardados.
create or replace function bm_pinto.registration_year_190(p_id uuid) returns integer
language sql stable set search_path='' as $$
 select case when d.details->'privacy'->>'version'~'^[0-9]{4}-' then left(d.details->'privacy'->>'version',4)::integer
 else 2026 end
 from bm_pinto.registration_tests r left join bm_pinto.registration_test_details d on d.registration_id=r.id where r.id=p_id;
$$;
revoke all on function bm_pinto.registration_year_190(uuid) from public,anon,authenticated;
create or replace function bm_pinto.registration_due_190(p_id uuid,p_installment integer) returns date
language plpgsql stable set search_path='' as $$declare year_value integer;value text;begin
 year_value:=bm_pinto.registration_year_190(p_id);
 select rules->'paymentDates'->>(p_installment-1) into strict value from bm_pinto.campaign_rules_190 where start_year=year_value;
 if p_installment not between 1 and 3 or value is null then raise exception 'Calendario no configurado';end if;
 return (year_value::text||'-'||value)::date;
end;$$;
revoke all on function bm_pinto.registration_due_190(uuid,integer) from public,anon,authenticated;
create or replace function bm_pinto.protect_campaign_rules_190() returns trigger
language plpgsql set search_path='' as $$begin
 if TG_OP='UPDATE' and new.start_year=old.start_year and new.rules=old.rules then return new;end if;
 if exists(select 1 from bm_pinto.registration_tests r where bm_pinto.registration_year_190(r.id)=old.start_year)
 or exists(select 1 from bm_pinto.membership_test_requests where season=old.start_year::text||'/'||(old.start_year+1)::text) then
  raise exception 'La campaña ya tiene registros. No se pueden cambiar sus reglas históricas' using errcode='55000';end if;
 if TG_OP='DELETE' then return old;end if;return new;
end;$$;
revoke all on function bm_pinto.protect_campaign_rules_190() from public,anon,authenticated;
drop trigger if exists protect_campaign_rules_190 on bm_pinto.campaign_rules_190;
create trigger protect_campaign_rules_190 before update or delete on bm_pinto.campaign_rules_190 for each row execute function bm_pinto.protect_campaign_rules_190();

-- Copias privadas para revertir solo estas adaptaciones de lectura/cálculo.
create table if not exists bm_pinto.campaign_function_backup_190(signature text primary key,definition text not null);
alter table bm_pinto.campaign_function_backup_190 enable row level security;
revoke all on bm_pinto.campaign_function_backup_190 from public,anon,authenticated;
do $$declare signature text;definition text;updated text;begin
 foreach signature in array array['bm_pinto.prepare_membership_quote_2026_impl(uuid,text,text)','public.bm_pinto_my_membership_requests()','bm_pinto.registration_membership_payment_plan(uuid)'] loop
  if to_regprocedure(signature) is null then raise exception 'Falta la función requerida %',signature;end if;
  definition:=pg_get_functiondef(to_regprocedure(signature));
  insert into bm_pinto.campaign_function_backup_190 values(signature,definition) on conflict do nothing;
  updated:=definition;
  if signature like '%prepare_membership_quote%' then updated:=replace(updated,'''base_fee'',35','''base_fee'',bm_pinto.membership_fee_190()');
  elsif signature='public.bm_pinto_my_membership_requests()' then updated:=replace(updated,'''fee'',35-coalesce','''fee'',bm_pinto.membership_fee_190(r.season)-coalesce');
  else
   updated:=replace(updated,'date ''2026-07-01''','bm_pinto.registration_due_190(p_registration_id,1)');
   updated:=replace(updated,'date ''2026-09-15''','bm_pinto.registration_due_190(p_registration_id,2)');
   updated:=replace(updated,'date ''2026-12-24''','bm_pinto.registration_due_190(p_registration_id,3)');
  end if;
  if updated<>definition then execute updated;
  elsif (signature like '%registration_membership_payment_plan%' and strpos(definition,'registration_due_190')=0)
    or (signature not like '%registration_membership_payment_plan%' and strpos(definition,'membership_fee_190')=0) then
   raise exception 'La definición de % ha cambiado. Revisa la migración antes de publicarla',signature;
  end if;
 end loop;
end$$;
-- El listado de socios sigue su campaña propia, aunque se abra otra deportiva.
create or replace view bm_pinto.admin_member_rows_189 as
 select r.id,r.received_at,r.kind,r.season,r.identifier_hash,
 case when r.kind='renew' then jsonb_build_object('fullName',previous.profile->>'fullName','email',previous.profile->>'email') else r.profile end as profile,
 r.approved_at,r.rejected_at,r.awaiting_receipt,r.is_campaign,
 case when r.is_campaign then delivery.state else r.card_state end as card_state,a.archived_at,
 coalesce(discounts.membership_discount,0) as membership_discount,coalesce(discounts.installment_discount,0) as installment_discount,
 previous.profile is not null as previous_member,
 case when a.archived_at is not null then 'archived' when r.rejected_at is not null then 'rejected' when r.approved_at is not null then 'approved' when r.awaiting_receipt then 'awaiting' else 'pending' end as state
 from bm_pinto.membership_test_requests r
 left join lateral(select bm_pinto.renewal_member_profile(r.identifier_hash) profile offset 0)previous on true
 left join bm_pinto.membership_card_deliveries delivery on delivery.request_id=r.id
 left join bm_pinto.membership_request_archives a on a.request_id=r.id
 left join lateral(select sum(amount) filter(where target='membership') membership_discount,sum(amount) filter(where target='installment') installment_discount
  from bm_pinto.membership_test_child_discounts where request_id=r.id)discounts on true
 where r.season=(select membership_year::text||'/'||(membership_year+1)::text from bm_pinto.campaign_ui_control_190 where singleton);
notify pgrst,'reload schema';
commit;
