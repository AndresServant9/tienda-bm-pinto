-- Excluye años históricos erróneos del selector, sin corregir ni borrar fichas.
begin;
create or replace function public.bm_pinto_player_data_options_205(p_season text default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare season_value text;f jsonb;begin
 perform bm_pinto.require_management_204();
 select coalesce(p_season,start_year::text||'/'||(start_year+1)::text) into season_value from bm_pinto.campaign_release_state where singleton;
 f:=bm_pinto.player_data_filters_205(jsonb_build_object('season',season_value));
 return (with selected as materialized(select * from bm_pinto.player_data_source_205 where season=season_value)
 select jsonb_build_object('season',season_value,
  'seasons',(select jsonb_agg(season order by season desc) from(select distinct season from bm_pinto.player_data_source_205 union select season_value) s),
  'teams',coalesce((select jsonb_agg(jsonb_build_object('key',team_key,'name',team_name) order by team_name) from(select distinct team_key,team_name from selected)t),'[]'),
  'birth_years',coalesce((select jsonb_agg(birth_year order by birth_year desc) from(select distinct extract(year from birth)::integer as birth_year from selected where birth between date '1900-01-01' and (now() at time zone 'Europe/Madrid')::date)b),'[]')));
end;$$;
notify pgrst,'reload schema';
commit;
