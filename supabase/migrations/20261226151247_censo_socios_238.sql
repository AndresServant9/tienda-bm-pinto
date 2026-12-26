-- 238. Directorio de consulta del panel. Sin nuevas tablas ni permisos de lectura directa.
create or replace function bm_pinto.member_directory_238(
  p_season text, p_search text, p_filter text, p_page integer, p_export boolean
) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  current_season text;
  chosen text;
  seasons text[];
  needle text;
  doc text;
  today date := (now() at time zone 'Europe/Madrid')::date;
  prior text;
  older text;
  result jsonb;
begin
  perform bm_pinto.require_management_204();
  if p_filter is null or p_filter not in ('all','lifetime','shared','vote','review') or
     p_page is null or p_page not between 1 and 100000 or length(p_search)>100 then
    raise exception 'Filtros incorrectos' using errcode='22023';
  end if;
  current_season := bm_pinto.membership_season_191();
  chosen := coalesce(nullif(p_season,''),current_season);
  select array_agg(season order by season desc) into seasons from (
    select current_season as season
    union select season from bm_pinto.memberships
    union select season from bm_pinto.membership_renewal_directory where season<current_season
    union select season from bm_pinto.membership_legacy_records where duplicate_of_record_key is null and season<current_season
    union select season from bm_pinto.membership_test_requests
      where is_campaign and approved_at is not null and rejected_at is null and not awaiting_receipt
  ) available;
  if not (chosen=any(seasons)) then raise exception 'Temporada no disponible' using errcode='22023'; end if;

  if p_filter in ('vote','review') and chosen<>current_season then
    raise exception 'El censo corresponde a la campaña actual' using errcode='22023';
  end if;
  prior := bm_pinto.campaign_label_191(left(chosen,4)::int-1);
  older := bm_pinto.campaign_label_191(left(chosen,4)::int-2);
  needle := translate(lower(btrim(coalesce(p_search,''))),'áéíóúüñ','aeiouun');
  doc := bm_pinto.normalize_member_id(needle);

  with
  directory as materialized (
    select d.identifier_hash as key, d.full_name, d.profile,
      coalesce(c.identifier_hash,d.identifier_hash) as person_key
    from bm_pinto.membership_renewal_directory d
    left join bm_pinto.membership_renewal_directory c on c.season=d.season
      and d.profile->>'identifierAlias'='true'
      and c.identifier_hash=d.profile->>'canonicalIdentifierHash'
    where d.season=chosen
  ),
  -- Un registro por identidad. Un alias formal no suma un socio.
  sources as (
    select m.identifier_hash as key, null::text as name, 'club' as origin, 3 as priority
      from bm_pinto.memberships m where m.season=chosen
    union all
    select r.identifier_hash, coalesce(nullif(btrim(r.profile->>'fullName'),''),bm_pinto.request_profile_192(r.id)->>'fullName'), 'app', 2
      from bm_pinto.membership_test_requests r
      where r.season=chosen and r.is_campaign and r.approved_at is not null
        and r.rejected_at is null and not r.awaiting_receipt
    union all
    select l.identifier_hash,l.full_name,'lifetime',1 from bm_pinto.lifetime_memberships l
      where chosen=current_season
    union all
    select d.key,d.full_name,'directory',4 from directory d where chosen<current_season
  ),
  people as (
    select distinct on (coalesce(d.person_key,s.key))
      coalesce(d.person_key,s.key) as key,s.name,s.origin
    from sources s left join directory d on d.key=s.key
    order by coalesce(d.person_key,s.key),s.priority,s.key,s.name
  ),
  -- Solo se expanden los nombres asociados expresamente en ese padrón.
  -- Un DNI familiar no convierte al resto de personas en vitalicias.
  listed as (
    select p.key, n.full_name, case when n.pos>0 then 'club'
      when d.profile->>'lifetime'='true' then 'lifetime' else p.origin end as origin
    from people p left join directory d on d.key=p.key
    cross join lateral (
      select distinct on (translate(lower(btrim(a.full_name)),'áéíóúü','aeiouu'))
        btrim(a.full_name) as full_name,a.pos
      from (
        select coalesce(nullif(btrim(p.name),''),nullif(btrim(d.full_name),''),'Nombre pendiente') as full_name,0 as pos
        union all
        select x.value,x.ord from jsonb_array_elements_text(
           case when jsonb_typeof(d.profile->'associatedNames')='array'
           then d.profile->'associatedNames' else '[]'::jsonb end
        ) with ordinality x(value,ord)
        where btrim(x.value)<>'' and lower(btrim(x.value))<>lower(btrim(d.full_name))
      ) a
      order by translate(lower(btrim(a.full_name)),'áéíóúü','aeiouu'),a.pos
    ) n
    union all
    select h.identifier_hash,h.full_name,'archive' from bm_pinto.membership_legacy_records h
      where h.season=chosen and chosen<current_season and h.duplicate_of_record_key is null
      and not exists(select 1 from people pp where pp.key=h.identifier_hash)
  ),
  roster as materialized (
    select l.*,translate(lower(l.full_name),'áéíóúüñ','aeiouun') as sort_name,
      l.key is not null and count(*) over (partition by l.key)>1 as shared,
      case when i.identifier ~ '^[0-9XYZ][0-9]{7}[A-Z]$' then right(i.identifier,3) end as ending
    from listed l left join bm_pinto.membership_identifiers i on i.identifier_hash=l.key
  ),
  -- Usar altas fechadas y renovaciones consecutivas, nunca la fecha de importación.
  evidence as materialized (
    select r.season,r.identifier_hash as key,
      coalesce(nullif(r.profile->>'fullName',''),bm_pinto.request_profile_192(r.id)->>'fullName') as who,
      r.profile->>'birth' as birth,(r.received_at at time zone 'Europe/Madrid')::date as joined
    from bm_pinto.membership_test_requests r
    where p_filter in ('vote','review') and r.season in (chosen,prior,older) and r.is_campaign
      and r.approved_at is not null and r.rejected_at is null and not r.awaiting_receipt
    union all
    select h.season,h.identifier_hash,h.profile->>'fullName',h.profile->>'birth',
      case when h.source_date ~ '^[0-9]{1,2}/[0-9]{1,2}/[0-9]{4}( |$)'
        then to_date(split_part(h.source_date,' ',1),'DD/MM/YYYY') end
    from bm_pinto.membership_history h
    where p_filter in ('vote','review') and h.season in (chosen,prior,older)
    union all
    select d.season,d.identifier_hash,d.full_name,d.profile->>'birth',null::date
    from bm_pinto.membership_renewal_directory d
    where p_filter in ('vote','review') and d.season in (chosen,prior,older)
  ),
  checks as (
    select r.*,case
      when p_filter not in ('vote','review') then null
      when r.shared then 'Documento compartido'
      when e.dob > (today - interval '18 years')::date and e.dobs=1 then 'no'
      when not coalesce(e.previous,false) and coalesce(e.current_start>today-365,true)
        then case when e.uncertain or r.origin='lifetime' then 'Revisar antigüedad' else 'no' end
      when e.current_start>today then 'no'
      when e.previous and not coalesce(e.continued,false) and e.previous_start is null then 'Falta fecha de alta'
      when e.previous and not coalesce(e.continued,false) and e.previous_start>today-365 then 'no'
      when e.dobs=0 then 'Falta fecha de nacimiento'
      when e.dobs>1 then 'Revisar fecha de nacimiento'
      else 'yes' end as eligibility
    from roster r cross join lateral (
      select min(dob) filter(where same_person) as dob,count(distinct dob) filter(where same_person) as dobs,
        bool_or(season=prior and same_person) as previous,
        bool_or(season=prior and not same_person) as uncertain,
        bool_or(season=older and same_person and joined<=today-365) as continued,
        min(joined) filter(where season=prior and same_person) as previous_start,
        min(joined) filter(where season=chosen and same_person) as current_start
      from (
        select season,joined,coalesce(translate(lower(btrim(who)),'áéíóúüñ','aeiouun')=r.sort_name,false) as same_person,
          case when birth ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' and pg_input_is_valid(birth,'date') then birth::date end as dob
        from evidence where key=r.key
      ) src
    ) e
  ),
  filtered as materialized (
    select * from checks where
      (p_filter='all' or (p_filter='lifetime' and origin='lifetime') or (p_filter='shared' and shared) or (p_filter='vote' and eligibility='yes') or (p_filter='review' and eligibility not in ('yes','no')))
      and (needle='' or strpos(sort_name,needle)>0 or
       (doc ~ '^[0-9XYZ][0-9]{7}[A-Z]$' and key=encode(sha256(convert_to(doc,'UTF8')),'hex')))
  ),
  stats as (
    select count(*) as matches,least(p_page,greatest(1,(count(*)+19)/20)) as page from filtered
  ),
  slice as (
    select * from filtered order by sort_name,key,full_name
    limit (case when p_export then null else 20 end) offset (case when p_export then 0 else (select (page-1)*20 from stats) end)
  )
  select jsonb_build_object(
    'as_of',today,'seasons',seasons,'season',chosen,'current',current_season,
    'total',(select count(*) from roster),'archive',exists(select 1 from roster where origin='archive'),
    'matches',stats.matches,'page',stats.page,'pages',greatest(1,(stats.matches+19)/20),
    'rows',coalesce((select jsonb_agg(jsonb_build_object('name',full_name,'ending',ending,'review',case when p_filter='review' then eligibility end,
         'shared',shared,'lifetime',origin='lifetime','archive',origin='archive') order by sort_name,key,full_name)
         from slice),'[]'::jsonb)
  ) into result from stats;
  return result;
end;
$$;

-- La llamada pública solo delega. La autorización se comprueba dentro de la función privada.
revoke all on function bm_pinto.member_directory_238(text,text,text,integer,boolean) from public,anon,authenticated,service_role;
grant execute on function bm_pinto.member_directory_238(text,text,text,integer,boolean) to authenticated;
create or replace function public.bm_pinto_member_directory_238(
  p_season text default '',p_search text default '',p_filter text default 'all',p_page integer default 1,p_export boolean default false
) returns jsonb language sql stable security invoker set search_path = ''
return bm_pinto.member_directory_238(p_season,p_search,p_filter,p_page,p_export);
revoke all on function public.bm_pinto_member_directory_238(text,text,text,integer,boolean) from public,anon,authenticated,service_role;
grant execute on function public.bm_pinto_member_directory_238(text,text,text,integer,boolean) to authenticated;
