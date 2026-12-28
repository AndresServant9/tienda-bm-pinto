do $$begin if md5(pg_get_functiondef('bm_pinto.prepare_registration_dorsals_192(integer)'::regprocedure)) is distinct from '1c41b79312871b7ccb27c1e2ed8a432a' then raise exception 'Revisar version';end if;end$$;

do $$declare n integer;
begin
with candidates as materialized (
select h.source_row,h.player_key,h.profile->>'birth' as previous,l.birth
from bm_pinto.registration_history h join bm_pinto.dorsal_player_links l on l.source_row=h.source_row
join bm_pinto.dorsal_assignments a on a.id=l.assignment_id and a.season_year=2026 and a.state='active'
where h.is_current and h.season='2026/2027' and h.source_row in (79,97,133) and h.player_key=l.source_player_key

and not exists(select from bm_pinto.family_history_players fp where fp.source_row=h.source_row)
)
update bm_pinto.registration_history h set profile=jsonb_set(h.profile,'{birth}',to_jsonb(c.birth))
from candidates c where h.season='2026/2027' and h.is_current and h.source_row=c.source_row and h.player_key=c.player_key
and h.profile->>'birth'=c.previous
and (select encode(sha256(convert_to(string_agg(source_row::text||':'||previous||':'||birth::text,',' order by source_row),'UTF8')),'hex') from candidates)='d8d76037376988219ee0082591ff972a8a93f763b2ba74e7f3e4cc95421161c8';
get diagnostics n=row_count;
if n<>3 then raise exception 'Revisar datos de origen';end if;
end$$;
CREATE OR REPLACE FUNCTION bm_pinto.prepare_registration_dorsals_192(p_year integer)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare source_year integer;reserved_count integer;begin
 select start_year into strict source_year from bm_pinto.campaign_release_state where singleton;
 if p_year<>source_year+1 or not exists(select 1 from bm_pinto.campaign_windows_191 where start_year=p_year and not registration_enabled) or exists(select 1 from bm_pinto.registration_tests r where bm_pinto.registration_year_190(r.id)=p_year) then raise exception 'La reserva de dorsales debe prepararse antes de abrir o registrar la campaña siguiente';end if;
 perform pg_advisory_xact_lock(140026);
 insert into bm_pinto.dorsal_assignments(season_year,division,number,birth_min,birth_max,player_name,owner_id,state,source_key,preserve_existing)
 select p_year,division,number,birth_min,birth_max,player_name,owner_id,state,'carry:'||p_year||':'||id,true from bm_pinto.dorsal_assignments where season_year=source_year and state<>'released' and (source_year<>2026 or owner_id is not null or registration_id is not null or not preserve_existing or exists(select from bm_pinto.dorsal_player_links dl where dl.assignment_id=bm_pinto.dorsal_assignments.id) or exists(select from bm_pinto.registration_dorsals rd where rd.assignment_id=bm_pinto.dorsal_assignments.id)) and not exists(select 1 from bm_pinto.withdrawal_dorsals_214 wd where wd.assignment_id=bm_pinto.dorsal_assignments.id)
 on conflict(source_key) do update set division=excluded.division,number=excluded.number,birth_min=excluded.birth_min,birth_max=excluded.birth_max,player_name=excluded.player_name,owner_id=excluded.owner_id,state=excluded.state,preserve_existing=true;
 update bm_pinto.dorsal_assignments target set state='released' where target.season_year=p_year and target.source_key like 'carry:'||p_year||':%' and not exists(select 1 from bm_pinto.dorsal_assignments source where target.source_key='carry:'||p_year||':'||source.id and source.state<>'released' and (source_year<>2026 or source.owner_id is not null or source.registration_id is not null or not source.preserve_existing or exists(select from bm_pinto.dorsal_player_links dl where dl.assignment_id=source.id) or exists(select from bm_pinto.registration_dorsals rd where rd.assignment_id=source.id)) and not exists(select 1 from bm_pinto.withdrawal_dorsals_214 wd where wd.assignment_id=source.id));
 insert into bm_pinto.dorsal_player_links(assignment_id,source_player_key,canonical_name,birth,email_hashes,source_row)
 select target.id,l.source_player_key,l.canonical_name,l.birth,l.email_hashes,l.source_row from bm_pinto.dorsal_assignments source join bm_pinto.dorsal_player_links l on l.assignment_id=source.id join bm_pinto.dorsal_assignments target on target.source_key='carry:'||p_year||':'||source.id where source.season_year=source_year and source.state<>'released' and (source_year<>2026 or source.owner_id is not null or source.registration_id is not null or not source.preserve_existing or exists(select from bm_pinto.dorsal_player_links dl where dl.assignment_id=source.id) or exists(select from bm_pinto.registration_dorsals rd where rd.assignment_id=source.id)) and not exists(select 1 from bm_pinto.withdrawal_dorsals_214 wd where wd.assignment_id=source.id)
 on conflict(assignment_id) do update set source_player_key=excluded.source_player_key,canonical_name=excluded.canonical_name,birth=excluded.birth,email_hashes=excluded.email_hashes,source_row=excluded.source_row;
 select count(*) into reserved_count from bm_pinto.dorsal_assignments where season_year=p_year and source_key like 'carry:'||p_year||':%' and state<>'released';
 insert into bm_pinto.dorsal_campaign_preparations_192(start_year,source_year,reserved) values(p_year,source_year,reserved_count) on conflict(start_year) do update set prepared_at=now(),source_year=excluded.source_year,reserved=excluded.reserved;
 return reserved_count;
end;$function$
;
