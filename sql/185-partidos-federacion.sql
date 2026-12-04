-- Copia numerada de supabase/migrations/20261204221444_partidos_federacion_185.sql
-- 185: primera fase de calendarios oficiales. No sincroniza partidos ni envía avisos.
-- Requiere 183. Equipos verificados el 04/12/2026. A/B solo divide calendarios.
begin;
create table if not exists bm_pinto.federation_teams_185 (
 season_year integer not null, team_key text not null, variant text not null,
 federation_id integer not null, group_id integer not null check(group_id>0),
 federation_name text not null, checked_on date not null, sort_order integer not null,
 primary key(season_year,team_key,variant),unique(season_year,federation_id)
);
alter table bm_pinto.federation_teams_185 enable row level security;
revoke all on bm_pinto.federation_teams_185 from public,anon,authenticated;
insert into bm_pinto.federation_teams_185 values
(2026,'nacional:male','Equipo',225350,1038396,'Grupo Egido BM Pinto','2026-12-04',0),
(2026,'senior:female','Equipo',225815,1039360,'Grupo Egido BM Pinto 2nf','2026-12-04',1),
(2026,'senior:male','Equipo',225816,1038680,'Grupo Egido BM Pinto 1tm','2026-12-04',2),
(2026,'juvenil:female','Equipo',225817,1038734,'Grupo Egido BM Pinto 1jf','2026-12-04',3),
(2026,'cadete:female','A',225818,1038738,'Grupo Egido BM Pinto 1cf','2026-12-04',4),
(2026,'infantil:male','Equipo',225819,1038721,'Grupo Egido BM Pinto 1im','2026-12-04',5),
(2026,'infantil:female','A',225820,1038749,'Grupo Egido BM Pinto 1if','2026-12-04',6),
(2026,'cadete:male','A',225821,1038715,'Grupo Egido BM Pinto 1cm','2026-12-04',7),
(2026,'alevin:female','Equipo',226065,1039373,'Grupo Egido BM Pinto Af','2026-12-04',8),
(2026,'infantil:female','B',226125,1039678,'Grupo Egido BM Pinto 2if','2026-12-04',9),
(2026,'alevin:male','Equipo',226126,1039454,'Grupo Egido BM Pinto Amo','2026-12-04',10),
(2026,'cadete:female','B',226129,1039676,'Grupo Egido BM Pinto 2cf','2026-12-04',11),
(2026,'juvenil:male','Equipo',226130,1039709,'Grupo Egido BM Pinto 2jm','2026-12-04',12),
(2026,'cadete:male','B',226347,1040384,'Grupo Egido BM Pinto 3cm','2026-12-04',13),
(2026,'benjamin:mixed','Rojo',227448,1040959,'Grupo Egido BM Pinto Rojo','2026-12-04',14),
(2026,'benjamin:mixed','Azul',227449,1040959,'Grupo Egido BM Pinto Azul','2026-12-04',15) on conflict do nothing;

create or replace function bm_pinto.match_group_185(p_team_key text,p_name text,p_extra boolean,p_start_date date) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object('key',p_team_key,'name',p_name,'extra',p_extra,'start_date',p_start_date,
 'teams',coalesce((select jsonb_agg(jsonb_build_object('id',t.federation_id,'variant',t.variant,'name',t.federation_name,'checked_on',t.checked_on,
 'url','https://resultadosbalonmano.isquad.es/maqueta/#v=equipo&team='||t.federation_id||'&id='||t.group_id||'&s=1&se=0&t=21&am=0&temp='||right(t.season_year::text,2)||right((t.season_year+1)::text,2)) order by t.sort_order)
 from bm_pinto.federation_teams_185 t where t.team_key=p_team_key and t.season_year=(select start_year from bm_pinto.campaign_release_state where singleton)),'[]'::jsonb));
$$;
revoke all on function bm_pinto.match_group_185(text,text,boolean,date) from public,anon,authenticated;
create or replace function public.bm_pinto_coach_matches_185(p_team_key text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare label text;begin
 perform bm_pinto.require_coach_179();
 select min(team_name) into label from bm_pinto.coach_roster_182 where team_key=p_team_key;
 if label is null then raise exception 'Revisa el equipo' using errcode='22023';end if;
 return jsonb_build_object('season',(select start_year::text||'/'||(start_year+1)::text from bm_pinto.campaign_release_state where singleton),
 'groups',jsonb_build_array(bm_pinto.match_group_185(p_team_key,label,false,null)));
end;$$;
create or replace function public.bm_pinto_player_matches_185(p_player_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=bm_pinto.verified_family_user(); p bm_pinto.family_players; is_admin boolean:=public.bm_pinto_is_admin();begin
 select * into p from bm_pinto.family_players where id=p_player_id;
 if not found or (is_admin is distinct from true and not (p.personal_account is not distinct from actor
 or (p.birth>(now() at time zone 'Europe/Madrid')::date-interval '18 years' and exists(select 1 from bm_pinto.family_accounts a where a.family_id=p.family_id and a.user_id=actor)))) then
 raise exception 'Acceso reservado' using errcode='42501';end if;
 return jsonb_build_object('season',(select start_year::text||'/'||(start_year+1)::text from bm_pinto.campaign_release_state where singleton),
 'groups',coalesce((select jsonb_agg(bm_pinto.match_group_185(r.team_key,r.team_name,r.extra,r.start_date) order by r.extra,r.sort_order,r.team_name)
 from (select distinct team_key,team_name,extra,start_date,sort_order from bm_pinto.coach_roster_182
 where ('p:'||p.id::text)=any(aliases) and start_date<=(now() at time zone 'Europe/Madrid')::date)r),'[]'::jsonb));
end;$$;
revoke all on function public.bm_pinto_coach_matches_185(text),public.bm_pinto_player_matches_185(uuid) from public,anon,authenticated;
grant execute on function public.bm_pinto_coach_matches_185(text),public.bm_pinto_player_matches_185(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
