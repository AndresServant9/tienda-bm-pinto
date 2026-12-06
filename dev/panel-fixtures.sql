-- Solo base ficticia local. No ejecutar en producción.
create or replace function bm_pinto.normalize_member_id(p text) returns text language sql immutable as $$select upper(regexp_replace(coalesce(p,''),'[[:space:].-]','','g'))$$;
create or replace function bm_pinto.renewal_member_profile(p text) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('fullName',full_name,'email',email) from bm_pinto.membership_renewal_directory where identifier_hash=p order by season desc limit 1;
$$;
create table if not exists bm_pinto.membership_card_deliveries(request_id uuid primary key,state text);
create table if not exists bm_pinto.membership_request_archives(request_id uuid primary key,archived_at timestamptz default now(),archived_by uuid);
create table if not exists bm_pinto.membership_test_child_discounts(request_id uuid,registration_id uuid,target text,amount numeric);
create table if not exists bm_pinto.demo_payment_plans_189(registration_id uuid primary key,plan jsonb);
alter table bm_pinto.membership_card_deliveries enable row level security;
alter table bm_pinto.membership_request_archives enable row level security;
alter table bm_pinto.membership_test_child_discounts enable row level security;
alter table bm_pinto.demo_payment_plans_189 enable row level security;
revoke all on bm_pinto.membership_card_deliveries,bm_pinto.membership_request_archives,bm_pinto.membership_test_child_discounts,bm_pinto.demo_payment_plans_189 from public,anon,authenticated;
do $$begin
 if to_regprocedure('bm_pinto.demo_payment_base_189(uuid)') is null then
  alter function public.bm_pinto_registration_test_payments(uuid) rename to demo_payment_base_189;
  alter function public.demo_payment_base_189(uuid) set schema bm_pinto;
 end if;
end$$;
create or replace function public.bm_pinto_registration_test_payments(p_registration_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$declare v jsonb;begin
 if not public.bm_pinto_is_admin() and not exists(select 1 from bm_pinto.registration_test_owners where registration_id=p_registration_id and user_id=auth.uid()) then raise exception 'Acceso reservado' using errcode='42501';end if;
 select plan into v from bm_pinto.demo_payment_plans_189 where registration_id=p_registration_id;
 return coalesce(v,bm_pinto.demo_payment_base_189(p_registration_id));
end;$$;
create or replace function public.bm_pinto_review_membership_test(p_id uuid,p_approve boolean default false) returns jsonb
language plpgsql security definer set search_path='' as $$declare r bm_pinto.membership_test_requests;begin
 if not public.bm_pinto_is_admin() then raise exception 'Acceso reservado' using errcode='42501';end if;
 if p_approve then update bm_pinto.membership_test_requests set approved_at=coalesce(approved_at,now()) where id=p_id and rejected_at is null and not awaiting_receipt returning * into r;
  if not found then raise exception 'La solicitud no se puede validar';end if;
 else select * into r from bm_pinto.membership_test_requests where id=p_id;end if;
 return jsonb_build_object('approved_at',r.approved_at,'file',encode(r.receipt,'base64'),'mime',r.mime);
end;$$;
create or replace function public.bm_pinto_manage_membership_requests(p_id uuid default null,p_archived boolean default null) returns jsonb
language plpgsql security definer set search_path='' as $$begin
 if not public.bm_pinto_is_admin() then raise exception 'Acceso reservado' using errcode='42501';end if;
 if p_archived is not null then
  perform pg_advisory_xact_lock(35272029);
  if not exists(select 1 from bm_pinto.membership_test_requests where id=p_id and rejected_at is not null and approved_at is null) then raise exception 'Solo se pueden archivar solicitudes rechazadas o canceladas';end if;
  if p_archived then insert into bm_pinto.membership_request_archives(request_id,archived_by) values(p_id,auth.uid()) on conflict do nothing;
  else delete from bm_pinto.membership_request_archives where request_id=p_id;end if;
 end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'received_at',r.received_at,'archived_at',a.archived_at)),'[]') from bm_pinto.membership_test_requests r left join bm_pinto.membership_request_archives a on a.request_id=r.id);
end;$$;
