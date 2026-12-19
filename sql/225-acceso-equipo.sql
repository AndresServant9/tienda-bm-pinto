-- Asignación inicial por equipo federado y temporada. Sin altas automáticas por futuras subidas.
insert into bm_pinto.stats_team_readers_224(reader_id,team,season,federation)
select distinct x.uid,x.team,x.season,x.federation from (
 select owner_id uid,team,season,federation from bm_pinto.stats_210
 union select reader_id,team,season,federation from bm_pinto.stats_readers_210
) x join bm_pinto.coach_accounts c on c.user_id=x.uid and c.active
on conflict do nothing;

create or replace function public.bm_pinto_stats_assign_225(p_coach uuid,p_season int,p_federation int,p_enabled boolean)
returns void language plpgsql security definer set search_path='' as $$
declare k text;
begin
 if public.bm_pinto_is_admin() is distinct from true then raise exception 'Solo administración' using errcode='42501';end if;
 if p_enabled is true then
  if not exists(select from bm_pinto.coach_accounts where user_id=p_coach and active) then raise exception 'Entrenador inactivo';end if;
  select team_key into strict k from bm_pinto.federation_teams_185 where season_year=p_season and federation_id=p_federation;
  insert into bm_pinto.stats_team_readers_224(reader_id,team,season,federation) values(p_coach,k,p_season,p_federation) on conflict do nothing;
 elsif p_enabled is false then
  delete from bm_pinto.stats_team_readers_224 where reader_id=p_coach and season=p_season and federation=p_federation;
 end if;
end $$;
revoke all on function public.bm_pinto_stats_assign_225(uuid,int,int,boolean) from public,anon;
grant execute on function public.bm_pinto_stats_assign_225(uuid,int,int,boolean) to authenticated;
notify pgrst,'reload schema';
