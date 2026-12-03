-- Corrige la consulta, sin asignar dorsales ni borrar inscripciones. Requiere SQL 179.
begin;
create table if not exists bm_pinto.coach_roster_states_180 (
 season_year integer not null check(season_year between 2020 and 2100),
 source_player_key text not null, state text not null check(state in ('active','withdrawn')),
 reason text not null, recorded_at timestamptz not null default now(),
 primary key(season_year,source_player_key)
);
alter table bm_pinto.coach_roster_states_180 enable row level security;
revoke all on bm_pinto.coach_roster_states_180 from public,anon,authenticated;
create table if not exists bm_pinto.coach_roster180_backup (id boolean primary key check(id),definition text not null);
alter table bm_pinto.coach_roster180_backup enable row level security;
revoke all on bm_pinto.coach_roster180_backup from public,anon,authenticated;
insert into bm_pinto.coach_roster180_backup values(true,pg_get_viewdef('bm_pinto.coach_roster_179'::regclass,true)) on conflict do nothing;

-- source_player_key es el vínculo ya aprobado por el club. Las fechas originales
-- pueden estar mal y la fila puede cambiar. Nunca se enlaza por parecido de nombre.
create or replace view bm_pinto.coach_roster_179 as
 with campaign as(select start_year season_year,start_year::text||'/'||(start_year+1)::text season from bm_pinto.campaign_release_state where singleton),
 source as(
  select coalesce('p:'||link.player_id::text,'h:'||encode(sha256(convert_to(jsonb_build_array(h.source_spreadsheet,h.source_sheet,h.source_row)::text,'UTF8')),'hex')) key,
   h.profile->>'name' name,bm_pinto.coach_birth_179(h.profile->>'birth') birth,h.profile->>'category' category,h.profile->>'division' division,
   h.source_row, null::uuid registration_id,null::integer player_index,1 priority,null::timestamptz received_at,h.player_key source_player_key
  from bm_pinto.registration_history h cross join campaign c left join bm_pinto.family_history_players link on link.source_row=h.source_row
  where h.is_current and h.season=c.season and not exists(select 1 from bm_pinto.coach_roster_states_180 st where st.season_year=c.season_year and st.source_player_key=h.player_key and st.state='withdrawn')
  union all
  select 'p:'||p.id::text,p.full_name,p.birth,
   case when r.summary->'players'->f.player_index->>'team'='national' then 'Primera Nacional' else r.summary->'players'->f.player_index->>'category' end,
   r.summary->'players'->f.player_index->>'division',null,f.registration_id,f.player_index,0,r.received_at,null::text
  from bm_pinto.family_registration_players f join bm_pinto.family_players p on p.id=f.player_id
  join bm_pinto.registration_tests r on r.id=f.registration_id cross join campaign c
  where bm_pinto.coach_birth_179(r.summary->>'registration_day') between make_date(c.season_year,1,1) and make_date(c.season_year+1,6,30)
 ), picked as(select distinct on(key) * from source where coalesce(btrim(name),'')<>'' order by key,priority,received_at desc nulls last,registration_id),
 numbered as(select p.*,(
  select array_agg(distinct a.number) from bm_pinto.dorsal_assignments a cross join campaign c
  where a.season_year=c.season_year and a.state='active' and (
   exists(select 1 from bm_pinto.registration_dorsals d where d.assignment_id=a.id and d.registration_id=p.registration_id and d.player_index=p.player_index)
   or exists(select 1 from bm_pinto.dorsal_player_links l join source s on s.key=p.key
    where l.assignment_id=a.id and (
     (s.source_player_key is not null and l.source_player_key=s.source_player_key)
     or (s.source_player_key is null and l.source_row=s.source_row and l.birth=s.birth and bm_pinto.dorsal_name(l.canonical_name)=bm_pinto.dorsal_name(s.name))
    ))
  )) numbers from picked p)
 select n.key,n.name,g.team_key,g.team_name,g.sort_order,
 case when cardinality(n.numbers)=1 then n.numbers[1] else null end dorsal,
 case when cardinality(n.numbers)>1 then 'review' when cardinality(n.numbers)=1 then 'assigned' else 'pending' end dorsal_status
 from numbered n cross join lateral bm_pinto.coach_group_179(n.category,n.division) g;
revoke all on bm_pinto.coach_roster_179 from public,anon,authenticated;
notify pgrst,'reload schema';
commit;
