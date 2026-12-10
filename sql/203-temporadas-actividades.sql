-- 203: las familias y entrenadores consultan la temporada activa; administración elige de una lista.
-- Solo cambia la consulta de actividades. No modifica campañas, importes ni registros.
begin;
create or replace function public.bm_pinto_activities_home_200(p_season text default null) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=bm_pinto.activity_actor_200(); staff boolean:=bm_pinto.activity_staff_200(); season_value text;active_year integer;active_season text;seasons text[];admin boolean:=coalesce(public.bm_pinto_is_admin(),false);
begin
 select start_year into strict active_year from bm_pinto.campaign_release_state where singleton;
 active_season:=active_year::text||'/'||(active_year+1)::text;
 season_value:=active_season;
 if admin then
  select array_agg(season order by season desc) into seasons from (
   select distinct season from bm_pinto.activities_200
   union select active_season
   union select (active_year+1)::text||'/'||(active_year+2)::text
  ) available;
  if p_season is not null then
   if not p_season=any(seasons) then raise exception 'Selecciona una temporada del listado.' using errcode='PT422';end if;
   season_value:=p_season;
  end if;
 else seasons:=array[active_season];
 end if;
 return jsonb_build_object('admin',admin,'staff',staff,'season',season_value,'active_season',active_season,'seasons',to_jsonb(seasons),
 'scopes',coalesce((select jsonb_agg(x.item) from (
 select jsonb_build_object('key','f:'||f.id::text,'label',f.name,'people',bm_pinto.activity_people_200('f:'||f.id::text)) item
 from bm_pinto.family_accounts a join bm_pinto.families f on f.id=a.family_id where a.user_id=actor
 union all select jsonb_build_object('key','u:'||actor::text,'label','Mi cuenta','people',bm_pinto.activity_people_200('u:'||actor::text))) x),'[]'),
 'activities',coalesce((select jsonb_agg(to_jsonb(a)-'created_by'||jsonb_build_object(
 'pending_requests',(select count(*) from bm_pinto.activity_requests_200 r join bm_pinto.activity_parties_200 p on p.id=r.party_id where p.activity_id=a.id and r.status='pending' and (staff or bm_pinto.activity_scope_visible_200(p.scope_key))),
 'review_payments',(select count(distinct pay.id) from bm_pinto.activity_payments_200 pay join bm_pinto.activity_allocations_200 x on x.payment_id=pay.id join bm_pinto.activity_parties_200 p on p.id=x.party_id where p.activity_id=a.id and pay.status='review' and (staff or bm_pinto.activity_scope_visible_200(p.scope_key))),
 'participants',(select count(*) from bm_pinto.activity_entries_200 e join bm_pinto.activity_parties_200 p on p.id=e.party_id where p.activity_id=a.id and e.active),
 'parties',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'label',p.label,'balance',bm_pinto.activity_balance_200(p.id))) from bm_pinto.activity_parties_200 p where p.activity_id=a.id and bm_pinto.activity_scope_visible_200(p.scope_key)),'[]')) order by a.changed_at desc)
 from bm_pinto.activities_200 a where a.season=season_value and (a.status<>'draft' or staff)),'[]'));
end;$$;


revoke all on function public.bm_pinto_activities_home_200(text) from public,anon,authenticated;
grant execute on function public.bm_pinto_activities_home_200(text) to authenticated;
notify pgrst,'reload schema';
commit;
