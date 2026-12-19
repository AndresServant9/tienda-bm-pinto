-- Categorías sin ficha federativa: solo amistosos, con los mismos permisos y revisión.
do $$
declare fn regprocedure:='public.bm_pinto_save_stats_210(text,int,int,text,date,text,jsonb,int)'::regprocedure;
src text:=pg_get_functiondef(fn); updated text;
begin
 updated:=replace(src,'if not exists(select from bm_pinto.campaign_release_state c join bm_pinto.federation_teams_185 f',
 $patch$if not exists(select from bm_pinto.campaign_release_state c where c.singleton and c.start_year=p_season
 and p_federation=0 and p_fixture like 'amistoso:'||p_day::text||':_%'
 and p_day between make_date(p_season,7,1) and make_date(p_season+1,6,30)
 and not exists(select from bm_pinto.federation_teams_185 f where f.team_key=p_team and f.season_year=p_season))
 and not exists(select from bm_pinto.campaign_release_state c join bm_pinto.federation_teams_185 f$patch$);
 if updated=src then raise exception 'Revisar validación de temporada';end if;
 execute updated;
end $$;
