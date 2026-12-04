-- Copia numerada de supabase/migrations/20261204230932_sedes_convocatorias_186.sql
-- 186: pabellones compartidos y convocatoria por partido. Requiere 185.
begin;
create table if not exists bm_pinto.match_venues_186 (
 id uuid primary key default gen_random_uuid(),name text not null check(length(name) between 3 and 150),town text not null check(length(town) between 2 and 100),address text not null check(length(address) between 4 and 250),
 source_url text,created_by uuid references auth.users(id),created_at timestamptz not null default now(),
 unique(name,town,address)
);
create table if not exists bm_pinto.match_plans_186 (
 season_year integer not null,team_id integer not null,event_key text not null check(event_key~'^[a-f0-9]{64}$'),identity text not null check(length(identity) between 3 and 1500),
 match_date date not null,match_time time,source_status text not null default 'pending',override_date date,override_time time,plan_status text not null default 'scheduled' check(plan_status in('scheduled','postponed','cancelled')),confirmed boolean not null default false,venue_id uuid references bm_pinto.match_venues_186(id),meeting_at timestamp without time zone,meeting_place text not null default '' check(length(meeting_place)<=200),
 version integer not null default 1,updated_by uuid not null references auth.users(id),updated_at timestamptz not null default now(),primary key(season_year,team_id,event_key)
);
create table if not exists bm_pinto.match_plan_audit_186 (
 id bigint generated always as identity primary key,season_year integer not null,team_id integer not null,event_key text not null,version integer not null,actor uuid not null references auth.users(id),saved_at timestamptz not null default now(),snapshot jsonb not null
);
alter table bm_pinto.match_venues_186 enable row level security;
alter table bm_pinto.match_plans_186 enable row level security;
alter table bm_pinto.match_plan_audit_186 enable row level security;
revoke all on bm_pinto.match_venues_186,bm_pinto.match_plans_186,bm_pinto.match_plan_audit_186 from public,anon,authenticated;
insert into bm_pinto.match_venues_186(name,town,address,source_url) values
 ('Pabellón Sandra Aguilar','Pinto','Calle Asturias, s/n, 28320','https://crtm.es/media/3tnejimg/serie_6_pinto_equipamientos.pdf'),
 ('Complejo Deportivo Patricia Chamorro','Pinto','Calle Sevilla, 23-25, 28320','https://localizasalud.sanidad.gob.es/maparecursos/main/ResourcesSearchDetail.action?id=2746'),
 ('Ciudad Deportiva Municipal El Juncal','Alcalá de Henares','Avenida de Madrid, 9, 28802','https://alcalaesdeporte.ayto-alcaladehenares.es/ciudad-deportiva-municipal-el-juncal/')
 on conflict do nothing;
create or replace function public.bm_pinto_coach_venues_186() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin perform bm_pinto.require_coach_179();return (select coalesce(jsonb_agg(jsonb_build_object('id',v.id,'name',v.name,'town',v.town,'address',v.address) order by v.town,v.name),'[]'::jsonb) from (select * from bm_pinto.match_venues_186 order by town,name limit 500)v);end;$$;
create or replace function public.bm_pinto_coach_add_venue_186(p_name text,p_town text,p_address text) returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid:=bm_pinto.require_coach_179();result uuid;begin
 if length(btrim(coalesce(p_name,''))) not between 3 and 150 or length(btrim(coalesce(p_town,''))) not between 2 and 100 or length(btrim(coalesce(p_address,''))) not between 4 and 250 then raise exception 'Completa nombre, municipio y dirección del pabellón' using errcode='22023';end if;
 insert into bm_pinto.match_venues_186(name,town,address,created_by) values(btrim(p_name),btrim(p_town),btrim(p_address),actor) on conflict(name,town,address) do update set name=excluded.name returning id into result;return result;
end;$$;
create or replace function bm_pinto.match_plans_read_186(p_team integer) returns jsonb language sql stable set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('event_key',p.event_key,'match_date',p.match_date,'match_time',p.match_time,'source_status',p.source_status,'override_date',p.override_date,'override_time',p.override_time,'plan_status',p.plan_status,'confirmed',p.confirmed,'venue',case when v.id is null then null else jsonb_build_object('id',v.id,'name',v.name,'town',v.town,'address',v.address) end,'meeting_at',p.meeting_at,'meeting_place',p.meeting_place,'version',p.version,'updated_at',p.updated_at) order by p.match_date),'[]'::jsonb)
 from bm_pinto.match_plans_186 p left join bm_pinto.match_venues_186 v on v.id=p.venue_id
 where p.team_id=p_team and p.season_year=(select start_year from bm_pinto.campaign_release_state where singleton);
$$;
revoke all on function bm_pinto.match_plans_read_186(integer) from public,anon,authenticated;
create or replace function public.bm_pinto_coach_save_match_186(p_team integer,p_identity text,p_date date,p_time time,p_venue uuid,p_meeting timestamp without time zone,p_place text,p_expected integer,p_source_status text,p_override_date date,p_override_time time,p_status text,p_confirmed boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=bm_pinto.require_coach_179();season integer;key text;old bm_pinto.match_plans_186;result bm_pinto.match_plans_186;effective_date date:=coalesce(p_override_date,p_date);effective_time time:=case when p_override_date is null then p_time else p_override_time end;begin
 select start_year into season from bm_pinto.campaign_release_state where singleton;
 if not exists(select 1 from bm_pinto.federation_teams_185 where season_year=season and federation_id=p_team) or p_date is null or p_date not between make_date(season,7,1) and make_date(season+1,6,30) or p_identity is null or length(p_identity) not between 3 and 1500 or p_expected is null or p_expected<0 or length(coalesce(p_place,''))>200 or p_source_status is null or p_source_status not in('pending','finished','postponed','cancelled') or p_status is null or p_status not in('scheduled','postponed','cancelled') or p_confirmed is null or effective_date not between make_date(season,7,1) and make_date(season+1,6,30) then raise exception 'Revisa el partido y los datos' using errcode='22023';end if;
 if p_venue is not null and not exists(select 1 from bm_pinto.match_venues_186 where id=p_venue) then raise exception 'Selecciona un pabellón del catálogo' using errcode='22023';end if;
 if p_meeting is not null and (p_meeting<effective_date::timestamp or p_meeting>=effective_date::timestamp+interval '1 day' or (effective_time is not null and p_meeting>effective_date+effective_time)) then raise exception 'La convocatoria debe ser el mismo día y anterior o igual a la hora del partido' using errcode='22023';end if;
 key:=encode(sha256(convert_to(p_team::text||'|'||p_identity,'UTF8')),'hex');
 perform pg_advisory_xact_lock(hashtextextended(season::text||'|'||p_team::text||'|'||key,186));
 select * into old from bm_pinto.match_plans_186 where season_year=season and team_id=p_team and event_key=key for update;
 if coalesce(old.version,0)<>p_expected then raise exception 'Otro entrenador ha actualizado el partido. Vuelve a consultarlo' using errcode='PT409';end if;
 insert into bm_pinto.match_plans_186(season_year,team_id,event_key,identity,match_date,match_time,source_status,override_date,override_time,plan_status,confirmed,venue_id,meeting_at,meeting_place,version,updated_by) values(season,p_team,key,p_identity,p_date,p_time,p_source_status,p_override_date,p_override_time,p_status,p_confirmed,p_venue,p_meeting,btrim(coalesce(p_place,'')),p_expected+1,actor)
 on conflict(season_year,team_id,event_key) do update set match_date=excluded.match_date,match_time=excluded.match_time,source_status=excluded.source_status,override_date=excluded.override_date,override_time=excluded.override_time,plan_status=excluded.plan_status,confirmed=excluded.confirmed,venue_id=excluded.venue_id,meeting_at=excluded.meeting_at,meeting_place=excluded.meeting_place,version=excluded.version,updated_by=excluded.updated_by,updated_at=now() returning * into result;
 insert into bm_pinto.match_plan_audit_186(season_year,team_id,event_key,version,actor,snapshot) values(season,p_team,key,result.version,actor,to_jsonb(result));
 return bm_pinto.match_plans_read_186(p_team);
end;$$;
create or replace function bm_pinto.match_group_185(p_team_key text,p_name text,p_extra boolean,p_start_date date) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('key',p_team_key,'name',p_name,'extra',p_extra,'start_date',p_start_date,
 'teams',coalesce((select jsonb_agg(jsonb_build_object('id',t.federation_id,'variant',t.variant,'name',t.federation_name,'checked_on',t.checked_on,'plans',bm_pinto.match_plans_read_186(t.federation_id),
 'url','https://resultadosbalonmano.isquad.es/maqueta/#v=equipo&team='||t.federation_id||'&id='||t.group_id||'&s=1&se=0&t=21&am=0&temp='||right(t.season_year::text,2)||right((t.season_year+1)::text,2)) order by t.sort_order)
 from bm_pinto.federation_teams_185 t where t.team_key=p_team_key and t.season_year=(select start_year from bm_pinto.campaign_release_state where singleton)),'[]'::jsonb));
$$;
revoke all on function public.bm_pinto_coach_venues_186(),public.bm_pinto_coach_add_venue_186(text,text,text),public.bm_pinto_coach_save_match_186(integer,text,date,time,uuid,timestamp without time zone,text,integer,text,date,time,text,boolean) from public,anon,authenticated;
grant execute on function public.bm_pinto_coach_venues_186(),public.bm_pinto_coach_add_venue_186(text,text,text),public.bm_pinto_coach_save_match_186(integer,text,date,time,uuid,timestamp without time zone,text,integer,text,date,time,text,boolean) to authenticated;
notify pgrst,'reload schema';
commit;
