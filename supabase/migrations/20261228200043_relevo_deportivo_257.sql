-- Una única consulta para el panel de preparación y la plantilla activa.
create or replace function bm_pinto.roster_257(p_year integer)
returns table(key text,name text,team_key text,team_name text,sort_order integer,dorsal integer,dorsal_status text)
language sql stable set search_path='' as $roster$
 with campaign as (
 select p_year as season_year,bm_pinto.campaign_label_191(p_year) as season
 ), source AS MATERIALIZED (
         SELECT COALESCE(('p:'::text || (link.player_id)::text), ('h:'::text || encode(sha256(convert_to((jsonb_build_array(h.source_spreadsheet, h.source_sheet, h.source_row))::text, 'UTF8'::name)), 'hex'::text))) AS key,
            (h.profile ->> 'name'::text) AS name,
            bm_pinto.coach_birth_179((h.profile ->> 'birth'::text)) AS birth,
            (h.profile ->> 'category'::text) AS category,
            (h.profile ->> 'division'::text) AS division,
            h.source_row,
            NULL::uuid AS registration_id,
            NULL::integer AS player_index,
            1 AS priority,
            NULL::timestamp with time zone AS received_at,
            h.player_key AS source_player_key
           FROM ((bm_pinto.registration_history h
             CROSS JOIN campaign c)
             LEFT JOIN bm_pinto.family_history_players link ON ((link.source_row = h.source_row)))
          WHERE (h.is_current AND (h.season = c.season) AND (NOT (EXISTS ( SELECT 1
                   FROM bm_pinto.coach_roster_states_180 st
                  WHERE ((st.season_year = c.season_year) AND (st.source_player_key = h.player_key) AND (st.state = 'withdrawn'::text))))))
        UNION ALL
         SELECT ('p:'::text || (p_1.id)::text),
            p_1.full_name,
            p_1.birth,
                CASE
                    WHEN ((((r.summary -> 'players'::text) -> f.player_index) ->> 'team'::text) = 'national'::text) THEN 'Primera Nacional'::text
                    ELSE (((r.summary -> 'players'::text) -> f.player_index) ->> 'category'::text)
                END AS "case",
            (((r.summary -> 'players'::text) -> f.player_index) ->> 'division'::text),
            NULL::integer,
            f.registration_id,
            f.player_index,
            0,
            r.received_at,
            NULL::text AS text
           FROM (((bm_pinto.family_registration_players f
             JOIN bm_pinto.family_players p_1 ON ((p_1.id = f.player_id)))
             JOIN bm_pinto.registration_tests r ON ((r.id = f.registration_id)))
             CROSS JOIN campaign c)
          WHERE bm_pinto.registration_year_190(r.id)=c.season_year
        ), picked AS MATERIALIZED (
         SELECT DISTINCT ON (source.key) source.key,
            source.name,
            source.birth,
            source.category,
            source.division,
            source.source_row,
            source.registration_id,
            source.player_index,
            source.priority,
            source.received_at,
            source.source_player_key
           FROM source
          WHERE (COALESCE(btrim(source.name), ''::text) <> ''::text)
          ORDER BY source.key, source.priority, source.received_at DESC NULLS LAST, source.registration_id
        ), links AS (
         SELECT p_1.key,
            d.assignment_id
           FROM (picked p_1
             JOIN bm_pinto.registration_dorsals d ON (((d.registration_id = p_1.registration_id) AND (d.player_index = p_1.player_index))))
        UNION ALL
         SELECT s.key,
            l.assignment_id
           FROM (source s
             JOIN bm_pinto.dorsal_player_links l ON ((l.source_player_key = s.source_player_key)))
        UNION ALL
         SELECT s.key,
            l.assignment_id
           FROM (source s
             JOIN bm_pinto.dorsal_player_links l ON (((l.source_row = s.source_row) AND (l.birth = s.birth) AND (bm_pinto.dorsal_name(l.canonical_name) = bm_pinto.dorsal_name(s.name)))))
          WHERE (s.source_player_key IS NULL)
        ), numbered AS (
         SELECT l.key,
            array_agg(DISTINCT a.number) AS numbers
           FROM ((links l
             JOIN bm_pinto.dorsal_assignments a ON ((a.id = l.assignment_id)))
             JOIN campaign c ON ((c.season_year = a.season_year)))
          WHERE (a.state = 'active'::text)
          GROUP BY l.key
        ), categories AS MATERIALIZED (
         SELECT DISTINCT picked.category,
            picked.division
           FROM picked
        ), teams AS MATERIALIZED (
         SELECT c.category,
            c.division,
            g_1.team_key,
            g_1.team_name,
            g_1.sort_order
           FROM (categories c
             CROSS JOIN LATERAL bm_pinto.coach_group_179(c.category, c.division) g_1(team_key, team_name, sort_order))
        )
 SELECT p.key,
    p.name,
    g.team_key,
    g.team_name,
    g.sort_order,
        CASE
            WHEN (cardinality(n.numbers) = 1) THEN n.numbers[1]
            ELSE NULL::integer
        END AS dorsal,
        CASE
            WHEN (cardinality(n.numbers) > 1) THEN 'review'::text
            WHEN (cardinality(n.numbers) = 1) THEN 'assigned'::text
            ELSE 'pending'::text
        END AS dorsal_status
   FROM ((picked p
     LEFT JOIN numbered n ON ((n.key = p.key)))
     JOIN teams g ON (((NOT (g.category IS DISTINCT FROM p.category)) AND (NOT (g.division IS DISTINCT FROM p.division)))));
$roster$;
revoke all on function bm_pinto.roster_257(integer) from public,anon,authenticated;
create or replace view bm_pinto.coach_roster_179 as
 select r.* from bm_pinto.campaign_release_state c
 cross join lateral bm_pinto.roster_257(c.start_year) r where c.singleton;

create table bm_pinto.sport_changes_257(
 season integer primary key, actor uuid not null, changed_at timestamptz not null default now(),
 coaches jsonb not null, players jsonb not null
);
alter table bm_pinto.sport_changes_257 enable row level security;
revoke all on bm_pinto.sport_changes_257 from public,anon,authenticated;

create or replace function public.bm_pinto_sport_preview_257()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare y integer; plan jsonb; reason text; today date:=bm_pinto.campaign_today_191();
begin
 perform bm_pinto.require_coach_admin_178();
 select start_year+1 into strict y from bm_pinto.campaign_release_state where singleton;
 if not exists(select from bm_pinto.campaign_windows_191 where start_year=y) then reason:='Falta configurar la siguiente temporada.';
 elsif today<make_date(y,7,1) then reason:='Disponible a partir del 1 de julio de '||y||'.';
 elsif not exists(select from bm_pinto.campaign_ui_control_190 where singleton
    and registration_year=y and membership_year=y)
 then reason:='Selecciona primero las campañas de inscripciones y socios de la nueva temporada.';
 end if;
 with roster as materialized (
  select r.* from bm_pinto.roster_257(y) r
  where not exists(select from bm_pinto.player_withdrawals_214 w where w.season_year=y and w.withdrawn_on<=greatest(today,make_date(y,7,1)) and r.key=any(w.aliases))
 ), teams as (
  select team_key k,min(team_name) label,count(*) n from roster group by team_key
 ), groups as (
  select t.*,coalesce(f.federation_id,0) fid,f.variant
  from teams t left join bm_pinto.federation_teams_185 f on f.team_key=t.k and f.season_year=y
 ), coaches as (
  select c.user_id id,coalesce(nullif(u.raw_user_meta_data->>'full_name',''),u.email) label
  from bm_pinto.coach_accounts c join auth.users u on u.id=c.user_id
  where c.active and u.email_confirmed_at is not null
 ), previous as (
  select distinct a.team k,a.reader_id id,f.variant from bm_pinto.stats_team_readers_224 a
  join coaches c on c.id=a.reader_id left join bm_pinto.federation_teams_185 f
   on f.season_year=a.season and f.team_key=a.team and f.federation_id=a.federation
  where a.season=y-1
 ), suggestions as (
  select g.*,array(select distinct p.id from previous p where p.k=g.k and
    (g.fid=0 or p.variant=g.variant or (p.variant in ('A','B') and g.variant in ('A','B'))) order by p.id) suggested,
   array(select a.reader_id from bm_pinto.stats_team_readers_224 a join coaches c on c.id=a.reader_id
     where a.season=y and a.team=g.k and a.federation=g.fid order by a.reader_id) assigned
  from groups g
 ), extras as (
  select distinct a.key id,a.name,m.team_key k,coalesce(t.label,a.team_name) label,b.team_name origin,
    case when b.key is null then 'Sin inscripción vinculada'
      when b.team_key=m.team_key then 'Ya es su equipo principal'
      when t.k is null then 'Equipo sin plantilla nueva'
      when exists(select from bm_pinto.coach_team_members_182 z where z.season_year=y and z.team_key=m.team_key and z.player_key=any(a.aliases)) then 'Vínculo ya gestionado'
    end reason
  from bm_pinto.coach_team_members_182 m join bm_pinto.coach_roster_182 a
   on m.team_key=a.team_key and a.extra and m.player_key=any(a.aliases)
  left join roster b on b.key=a.key left join teams t on t.k=m.team_key
  where m.season_year=y-1 and m.active
 )
 select jsonb_build_object('year',y,'reason',coalesce(reason,case when not exists(select from teams) then 'Todavía no hay plantillas para la nueva temporada.' end),
  'groups',coalesce((select jsonb_agg(g order by g.label,g.k,g.fid) from suggestions g),'[]'),
  'coaches',coalesce((select jsonb_agg(c order by c.label,c.id) from coaches c),'[]'),
  'missing',coalesce((select jsonb_agg(distinct coalesce(n.team_name,p.k) order by coalesce(n.team_name,p.k)) from previous p left join bm_pinto.coach_roster_179 n on n.team_key=p.k where not exists(select from teams t where t.k=p.k)),'[]'),
  'players',coalesce((select jsonb_agg(e order by e.name,e.id,e.k) from extras e),'[]')) into plan;
 return plan||jsonb_build_object('token',md5(plan::text));
end $$;
revoke all on function public.bm_pinto_sport_preview_257() from public,anon;
grant execute on function public.bm_pinto_sport_preview_257() to authenticated;

create or replace function public.bm_pinto_sport_apply_257(p_year integer,p_token text,p_coaches jsonb,p_players jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=bm_pinto.require_coach_admin_178(); plan jsonb; item record; added integer;
begin
 perform pg_advisory_xact_lock(1942027);
 if (select start_year from bm_pinto.campaign_release_state where singleton for update) + 1 is distinct from p_year then
  raise exception 'La temporada ha cambiado. Actualiza el panel.';
 end if;
 lock table bm_pinto.stats_team_readers_224,bm_pinto.coach_accounts,bm_pinto.coach_team_members_182,bm_pinto.federation_teams_185 in share row exclusive mode;
 plan:=public.bm_pinto_sport_preview_257();
 if p_token is distinct from plan->>'token' or plan->>'reason' is not null then
  raise exception 'Actualiza la revisión. %',coalesce(plan->>'reason','Han cambiado las asignaciones.');
 end if;
 if jsonb_typeof(p_coaches) is distinct from 'array' or jsonb_typeof(p_players) is distinct from 'array'
 or exists(select from jsonb_to_recordset(p_coaches) a(k text,fid int,id uuid)
    where not exists(select from jsonb_array_elements(plan->'groups') g where g->>'k'=a.k and (g->>'fid')::int=a.fid)
       or not exists(select from jsonb_array_elements(plan->'coaches') c where (c->>'id')::uuid=a.id))
 or exists(select from jsonb_to_recordset(p_players) a(k text,id text)
    where not exists(select from jsonb_array_elements(plan->'players') e where e->>'id'=a.id and e->>'k'=a.k and e->>'reason' is null))
 then raise exception 'Revisa las asignaciones seleccionadas.';end if;
 -- A y B comparten entrenadores, igual que en la gestión ordinaria (228).
 insert into bm_pinto.stats_team_readers_224(reader_id,team,season,federation)
 select distinct a.id,a.k,p_year,(g->>'fid')::int
 from jsonb_to_recordset(p_coaches) a(k text,fid int,id uuid)
 join jsonb_array_elements(plan->'groups') s on s->>'k'=a.k and (s->>'fid')::int=a.fid
 join jsonb_array_elements(plan->'groups') g on g->>'k'=a.k and
 ((g->>'fid')::int=a.fid or (s->>'variant' in ('A','B') and g->>'variant' in ('A','B')))
 on conflict do nothing;
 get diagnostics added=row_count;
 if exists(select from jsonb_array_elements(plan->'groups') g where not exists(
   select from bm_pinto.stats_team_readers_224 a join bm_pinto.coach_accounts c on c.user_id=a.reader_id and c.active
   join auth.users u on u.id=c.user_id and u.email_confirmed_at is not null
   where a.team=g->>'k' and a.season=p_year and a.federation=(g->>'fid')::int))
 then raise exception 'Asigna al menos un entrenador activo a cada equipo.';end if;
 update bm_pinto.campaign_release_state set start_year=p_year,changed_at=now() where singleton;
 for item in select distinct k,id from jsonb_to_recordset(p_players) a(k text,id text) loop
  perform public.bm_pinto_coach_set_member_182(item.k,item.id,true,0,make_date(p_year,7,1));
 end loop;
 insert into bm_pinto.sport_changes_257(season,actor,coaches,players) values(p_year,actor,p_coaches,p_players);
 return jsonb_build_object('year',p_year,'added',added,'state',bm_pinto.campaign_admin_state_194());
end $$;
revoke all on function public.bm_pinto_sport_apply_257(integer,text,jsonb,jsonb) from public,anon;
grant execute on function public.bm_pinto_sport_apply_257(integer,text,jsonb,jsonb) to authenticated;
