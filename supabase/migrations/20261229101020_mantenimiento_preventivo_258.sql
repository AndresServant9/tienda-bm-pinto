-- Último control local. Sin rutas, documentos, identificadores ni mensajes del sistema.
create table bm_pinto.maintenance_258 (
 singleton boolean primary key default true check(singleton),
 checked_at timestamptz not null default now(), snapshot_at timestamptz,
 restored_at timestamptz, backup_ok boolean not null, diagram_ok boolean not null,
 load_at timestamptz, load_ok boolean, p95_ms integer check(p95_ms>=0),
 migration_version text check(migration_version ~ '^[0-9]{14}$')
);
alter table bm_pinto.maintenance_258 enable row level security;
revoke all on bm_pinto.maintenance_258 from public,anon,authenticated,service_role;

create function bm_pinto.maintenance_status_258() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare y integer; report jsonb; latest text;
begin
 perform bm_pinto.require_coach_admin_178();
 select start_year into strict y from bm_pinto.campaign_release_state where singleton;
 if to_regclass('supabase_migrations.schema_migrations') is not null then
  execute 'select max(version) from supabase_migrations.schema_migrations' into latest;
 end if;
 with roster as materialized (select * from bm_pinto.coach_roster_182),
 access_checks as (
 select count(*) filter(where not c.relrowsecurity) rls,
 count(*) filter(where has_table_privilege('anon',c.oid,'select,insert,update,delete')
 or has_table_privilege('authenticated',c.oid,'insert,update,delete,truncate')) exposed
 from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace
 where n.nspname in ('bm_pinto','bm_pinto_backup','archivo') and c.relkind in ('r','p')
 )
 select jsonb_build_object(
 'local',(select to_jsonb(m)-'singleton' from bm_pinto.maintenance_258 m where singleton),
 'security',(select rls+exposed from access_checks),
 'constraints',(select count(*) from pg_catalog.pg_constraint c join pg_catalog.pg_namespace n on n.oid=c.connamespace where n.nspname in ('bm_pinto','archivo') and not convalidated and contype in ('f','c')),
 'duplicates',(select count(*) from (select key,team_key from roster group by key,team_key having count(*)>1) d),
 'dorsals',(select count(*) from roster where not extra and dorsal_status<>'assigned'),
 'teams',(select count(distinct r.team_key) from roster r where not exists(
 select from bm_pinto.stats_team_readers_224 a join bm_pinto.coach_accounts c on c.user_id=a.reader_id and c.active
 join auth.users u on u.id=c.user_id and u.email_confirmed_at is not null
 where a.season=y and a.team=r.team_key)),
 'unstaffed',(select jsonb_agg(distinct r.team_name order by r.team_name) from roster r where not exists(
 select from bm_pinto.stats_team_readers_224 a join bm_pinto.coach_accounts c on c.user_id=a.reader_id and c.active
 join auth.users u on u.id=c.user_id and u.email_confirmed_at is not null
 where a.season=y and a.team=r.team_key)),
 'archive',(select count(distinct f.inicio) from archivo.fuentes f where archivo.permitido(f.inicio) and not exists(select from archivo.cierres c where c.inicio=f.inicio and c.cerrado)),
 'undated',(select count(*) from archivo.fuentes where inicio is null),
 'latest',latest
 ) into report;
 return report;
end $$;
revoke all on function bm_pinto.maintenance_status_258() from public,anon,authenticated,service_role;
grant execute on function bm_pinto.maintenance_status_258() to authenticated;
create or replace function public.bm_pinto_system_health_246() returns jsonb
language sql stable security invoker set search_path=''
return bm_pinto.system_health_246() || jsonb_build_object('maintenance',bm_pinto.maintenance_status_258());
