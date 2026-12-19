create function public.bm_pinto_assignments_228(p_season int,p_team text,p_fid int,p_add uuid[],p_remove uuid[])
returns jsonb language plpgsql security definer set search_path='' as $$
declare catalog jsonb; ids int[];
begin
 if public.bm_pinto_is_admin() is distinct from true then raise exception 'Solo administración' using errcode='42501';end if;
 perform pg_advisory_xact_lock(p_season,hashtext(p_team));
 catalog:=public.bm_pinto_assignments_227(p_season);
 if not exists(select from jsonb_array_elements(catalog->'teams') t where t->>'k'=p_team and (t->>'fid')::int=p_fid)
 or exists(select from unnest(p_add) u(id) where not exists(select from bm_pinto.coach_accounts c where c.user_id=u.id and c.active))
 or p_add && p_remove then raise exception 'Revisa el equipo y los entrenadores';end if;
 select array_agg(b.federation_id) into ids from bm_pinto.federation_teams_185 a
 join bm_pinto.federation_teams_185 b on b.team_key=a.team_key and b.season_year=a.season_year
 where a.season_year=p_season and a.team_key=p_team and a.federation_id=p_fid
 and (a.federation_id=b.federation_id or (a.variant in ('A','B') and b.variant in ('A','B')));
 ids:=coalesce(ids,array[p_fid]);
 delete from bm_pinto.stats_team_readers_224 where season=p_season and team=p_team and federation=any(ids) and reader_id=any(p_remove);
 insert into bm_pinto.stats_team_readers_224(reader_id,team,season,federation)
 select u.id,p_team,p_season,f.id from unnest(p_add) u(id) cross join unnest(ids) f(id) on conflict do nothing;
 return public.bm_pinto_assignments_227(p_season);
end $$;
revoke all on function public.bm_pinto_assignments_228(int,text,int,uuid[],uuid[]) from public,anon;
grant execute on function public.bm_pinto_assignments_228(int,text,int,uuid[],uuid[]) to authenticated;
notify pgrst,'reload schema';
