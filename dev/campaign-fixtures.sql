-- Exclusivamente dependencias ficticias de ensayo. No ejecutar en producción.
create table if not exists bm_pinto.registration_test_agreements(registration_id uuid primary key,on_demand boolean default false,demand_balance numeric default 0);
create table if not exists bm_pinto.registration_test_agreement_payments(registration_id uuid,installment integer,amount numeric,due_on date);
create table if not exists bm_pinto.registration_test_payment_reviews(registration_id uuid,schedule text,installment integer,confirmed_at timestamptz,receipt_received_at timestamptz);
CREATE OR REPLACE FUNCTION bm_pinto.registration_membership_payment_plan(p_registration_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  registration jsonb;
  registered_on date;
  has_agreement boolean;
  result jsonb;
  demand boolean;
  balance numeric;
begin
  select summary, (received_at at time zone 'Europe/Madrid')::date
    into strict registration, registered_on from bm_pinto.registration_tests where id = p_registration_id;
  select exists (
    select 1 from bm_pinto.registration_test_agreements where registration_id = p_registration_id
  ) into has_agreement;

  select on_demand, demand_balance into demand, balance
  from bm_pinto.registration_test_agreements where registration_id = p_registration_id;

  with installments as (
    select 'agreement' as schedule, installment, amount, due_on
    from bm_pinto.registration_test_agreement_payments
    where registration_id = p_registration_id and has_agreement
    union all
    select 'standard', 1, (registration->>'total')::numeric, greatest(date '2026-07-01', registered_on)
    where registration->>'payment' = 'single'
    union all
    select 'standard', dates.installment, greatest(0, sum((player->'payments'->>(dates.installment - 1))::numeric)
      - case when dates.installment = 3 then coalesce((
          select sum(amount) from bm_pinto.membership_test_child_discounts
          where registration_id = p_registration_id and target = 'installment'
            and exists (select 1 from bm_pinto.membership_test_requests m
              where m.id = request_id and m.approved_at is not null)
        ),0) else 0 end),
      case when dates.installment = 1 and registration ? 'registration_day' then greatest(dates.due_on, registered_on) else dates.due_on end
    from (values (1, date '2026-07-01'), (2, date '2026-09-15'), (3, date '2026-12-24')) dates(installment, due_on)
    cross join jsonb_array_elements(registration->'players') player
    where registration->>'payment' = 'split'
    group by dates.installment, dates.due_on
  ), statuses as (
    select i.schedule, i.installment, i.amount, i.due_on, r.confirmed_at, r.receipt_received_at,
      case when i.amount = 0 then 'not_applicable'
        when r.confirmed_at is not null then 'confirmed'
        when r.receipt_received_at is not null then 'in_review'
        else 'pending' end as status
    from installments i
    left join bm_pinto.registration_test_payment_reviews r
      on r.registration_id = p_registration_id and r.schedule = i.schedule and r.installment = i.installment
    where i.schedule = 'agreement' or not has_agreement or r.installment is not null
  )
  select jsonb_build_object(
    'mode', case when demand then 'demand' when has_agreement then 'agreement' else registration->>'payment' end,
    'agreement_pending', has_agreement and not demand and count(*) filter (where schedule = 'agreement') = 0,
    'total', case when demand then balance + coalesce(sum(amount) filter (where schedule = 'standard' or due_on is not null), 0) else sum(amount) end,
    'confirmed', coalesce(sum(amount) filter (where status = 'confirmed'), 0),
    'in_review', coalesce(sum(amount) filter (where status = 'in_review'), 0),
    'pending', case when demand then balance - coalesce(sum(amount) filter (where due_on is null), 0) else coalesce(sum(amount) filter (where status = 'pending'), 0) end,
    'installments', coalesce(jsonb_agg(to_jsonb(statuses) order by schedule desc, installment), '[]'::jsonb)
  ) into result from statuses;
  return result;
end;
$function$;
create or replace function public.bm_pinto_registration_test_payments(p_registration_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$declare v jsonb;begin
 if not public.bm_pinto_is_admin() and not exists(select 1 from bm_pinto.registration_test_owners where registration_id=p_registration_id and user_id=auth.uid()) then raise exception 'Acceso reservado' using errcode='42501';end if;
 select plan into v from bm_pinto.demo_payment_plans_189 where registration_id=p_registration_id;
 return coalesce(v,bm_pinto.registration_membership_payment_plan(p_registration_id));
end;$$;
create or replace function bm_pinto.family_payment_snapshot_160(p_registration_id uuid) returns jsonb language sql stable security definer set search_path='' as $$select bm_pinto.registration_membership_payment_plan(p_registration_id)$$;
create or replace function public.bm_pinto_my_membership_requests() returns jsonb
language plpgsql stable security definer set search_path='' as $$declare actor uuid:=bm_pinto.verified_family_user();account_email text;begin
 select lower(btrim(email)) into account_email from auth.users where id=actor;
 return (select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'season',r.season,'kind',r.kind,'full_name',r.profile->>'fullName',
 'approved_at',r.approved_at,'rejected_at',r.rejected_at,'awaiting_receipt',r.awaiting_receipt,'is_campaign',r.is_campaign,'card_state',r.card_state,
 'fee',35-coalesce((select sum(amount) from bm_pinto.membership_test_child_discounts where request_id=r.id and target='membership'),0))
 order by r.received_at desc),'[]'::jsonb) from bm_pinto.membership_test_requests r
 where r.season='2026/2027' and lower(btrim(r.profile->>'email'))=account_email);
end;$$;
create or replace function bm_pinto.prepare_membership_quote_2026_impl(p_id uuid,p_identifier text,p_email text) returns jsonb language sql as $$select jsonb_build_object('id',p_id,'base_fee',35,'membership_discount',0,'pending_installment_discount',0)$$;
