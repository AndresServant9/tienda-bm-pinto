-- Vista personal incluso para cuentas con responsabilidades de gestión.
create or replace function public.bm_pinto_my_players_259()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare actor uuid := bm_pinto.verified_family_user();
begin
  return (select coalesce(jsonb_agg(jsonb_build_object(
    'id',p.id,'name',p.full_name,
    'category',coalesce(p.profile->'sports'->>'category',p.profile->'archive'->>'category')
  ) order by p.full_name,p.id),'[]'::jsonb)
  from bm_pinto.family_players p
  where p.personal_account=actor or (
    p.birth>(now() at time zone 'Europe/Madrid')::date-interval '18 years'
    and exists(select 1 from bm_pinto.family_accounts a
               where a.family_id=p.family_id and a.user_id=actor)
  ));
end;
$$;
revoke all on function public.bm_pinto_my_players_259() from public, anon;
grant execute on function public.bm_pinto_my_players_259() to authenticated;
