-- Solo en la demo. Las invitaciones para dar acceso siguen su circuito de la 260.
begin;
do $$
begin
  if not exists (select from auth.users where email='familia@example.test') then
    raise exception 'Se requiere la demo local';
  end if;
end $$;

create or replace function public.bm_pinto_club_reviews_278()
returns jsonb language plpgsql stable security definer set search_path=''
as $$
begin
  perform bm_pinto.verified_family_user();
  perform bm_pinto.require_management_204();
  return (
    select coalesce(jsonb_agg(r || case when r->>'kind'='duplicate' then
      jsonb_build_object('birth',p.birth)
    else
      jsonb_build_object('family_id',c.family_id,'email',c.email,'relationship',c.relationship,'players',minors.players)
    end order by r->>'name',r->>'key'),'[]'::jsonb)
    from jsonb_array_elements(public.bm_pinto_identity_cases()) r
    left join bm_pinto.family_players p on p.id=(r->>'player_id')::uuid
    left join bm_pinto.family_contacts c on 'contact:'||c.id=r->>'key'
    left join lateral (
      select jsonb_agg(jsonb_build_object('id',f.id,'name',f.full_name) order by f.full_name,f.id) players
      from bm_pinto.family_players f where f.family_id=c.family_id
        and f.birth>(now() at time zone 'Europe/Madrid')::date-interval '18 years'
    ) minors on true
    where r->>'kind'='duplicate' or (
      c.relationship in ('father','mother','guardian') and c.account_id is null
      and minors.players is not null
      and not exists (select from bm_pinto.family_contact_audit a where a.contact_id=c.id and a.action='revoke')
      and not exists (select from bm_pinto.family_invites_260 i where i.contact_id=c.id
        or (i.family_id=c.family_id and i.email=lower(btrim(c.email))))
      and not exists (select from bm_pinto.family_accounts a join auth.users u on u.id=a.user_id
        where a.family_id=c.family_id and lower(btrim(u.email))=lower(btrim(c.email)))
    )
  );
end $$;

-- Antes de decidir, volver a comprobar el contacto y los menores mostrados.
-- El rechazo cierra el caso sin borrar la ficha, los pedidos ni la inscripción.
create or replace function public.bm_pinto_decide_contact_278(p_case jsonb,p_confirm boolean,p_note text default '')
returns void language plpgsql security definer set search_path=''
as $$
declare
  c bm_pinto.family_contacts;
  current_case jsonb;
  result jsonb;
begin
  perform bm_pinto.verified_family_user();
  perform bm_pinto.require_management_204();
  if p_confirm is null or p_note is null or length(p_note)>500 or p_case->>'kind' is distinct from 'contact' then
    raise exception 'Decisión incorrecta' using errcode='22023';
  end if;
  -- Mismo orden de bloqueo que en bm_pinto_confirm_family_contact.
  select * into c from bm_pinto.family_contacts where 'contact:'||id=p_case->>'key';
  if not found then raise exception 'Caso no disponible' using errcode='PT409'; end if;
  perform pg_advisory_xact_lock(hashtextextended(lower(btrim(c.email)),162));
  select * into c from bm_pinto.family_contacts where id=c.id for update;
  select r into current_case from jsonb_array_elements(public.bm_pinto_club_reviews_278()) r
    where r->>'key'=p_case->>'key' and coalesce(r->>'decision','review')='review';
  if current_case is distinct from p_case then
    raise exception 'El caso ha cambiado. Actualiza la lista.' using errcode='PT409';
  end if;
  perform public.bm_pinto_review_identity_case('contact:'||c.id,'resolved',btrim(p_note));
  if p_confirm then
    result:=public.bm_pinto_confirm_family_contact(c.family_id,c.email,c.full_name,c.relationship);
    if result->>'contact_id' is distinct from c.id::text or result->>'login_granted' is distinct from 'false' then
      raise exception 'Revisa la relación familiar' using errcode='PT409';
    end if;
  end if;
end $$;
revoke all on function public.bm_pinto_club_reviews_278(),public.bm_pinto_decide_contact_278(jsonb,boolean,text) from public,anon;
grant execute on function public.bm_pinto_club_reviews_278(),public.bm_pinto_decide_contact_278(jsonb,boolean,text) to authenticated;
notify pgrst,'reload schema';
commit;
