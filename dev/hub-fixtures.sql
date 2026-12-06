-- Dependencias mínimas del resumen en la base ficticia local.
-- Producción utiliza sus funciones actuales de socios; este archivo NO se despliega.
create or replace function auth.jwt() returns jsonb language sql stable as $$
 select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb;
$$;
create table if not exists bm_pinto.registration_test_receipt_rejections(
 registration_id uuid references bm_pinto.registration_tests(id),schedule text,installment integer,reason text,
 primary key(registration_id,schedule,installment));
alter table bm_pinto.registration_test_receipt_rejections enable row level security;
revoke all on bm_pinto.registration_test_receipt_rejections from public,anon,authenticated;
alter table bm_pinto.membership_test_requests add column if not exists is_campaign boolean default true;
alter table bm_pinto.membership_test_requests add column if not exists card_state text;
create or replace function public.bm_pinto_my_membership_requests() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=bm_pinto.verified_family_user();account_email text;
begin
 select lower(btrim(email)) into account_email from auth.users where id=actor;
 return (select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'season',r.season,'kind',r.kind,
  'full_name',r.profile->>'fullName','approved_at',r.approved_at,'rejected_at',r.rejected_at,
  'awaiting_receipt',r.awaiting_receipt,'is_campaign',r.is_campaign,'card_state',r.card_state)
  order by r.received_at desc),'[]'::jsonb) from bm_pinto.membership_test_requests r
  where r.season='2026/2027' and lower(btrim(r.profile->>'email'))=account_email);
end;$$;
revoke all on function public.bm_pinto_my_membership_requests() from public,anon,authenticated;
grant execute on function public.bm_pinto_my_membership_requests() to authenticated;
