-- Confirmaciones personales del club. Los datos se cargan por separado y nunca se publican.
create table if not exists bm_pinto.adult_review_2627_239 (
  current_person text primary key check (current_person ~ '^[0-9a-f]{64}$'),
  previous_person text unique not null check (previous_person ~ '^[0-9a-f]{64}$'),
  confirmed_at timestamptz not null default now()
);
alter table bm_pinto.adult_review_2627_239 enable row level security;
revoke all on bm_pinto.adult_review_2627_239 from public,anon,authenticated,service_role;

do $migration$
declare
  body text := pg_get_functiondef('bm_pinto.member_directory_238(text,text,text,integer,boolean)'::regprocedure);
begin
  if position('adult_review_2627_239' in body)>0 then return; end if;
  if position('from roster r cross join lateral (' in body)=0 or
     position('when r.shared then' in body)=0 or position('when e.dobs=0 then' in body)=0 then
    raise exception 'Revisar la versión del censo antes de aplicar la confirmación';
  end if;
  body := replace(body,'from roster r cross join lateral (',$sql$
    from roster r
    left join bm_pinto.adult_review_2627_239 confirmed
      on chosen='2026/2027' and chosen=current_season and p_filter in ('vote','review')
      and confirmed.current_person=encode(sha256(convert_to(r.key||'|'||r.full_name,'UTF8')),'hex')
    cross join lateral ($sql$);
  body := replace(body,'when r.shared then','when r.shared and confirmed.current_person is null then');
  body := replace(body,'when e.dobs=0 then','when e.dobs=0 and confirmed.current_person is null then');
  -- Los dos padrones se comparan por persona. Se mantiene la fecha original del alta.
  body := replace(body,'from evidence where key=r.key',$sql$
    from evidence where key=r.key
    union all
    select h.season,h.joined,true,null::date from evidence h
      where h.season=prior and confirmed.previous_person is not null
        and encode(sha256(convert_to(h.key||'|'||h.who,'UTF8')),'hex')=confirmed.previous_person$sql$);
  if position('confirmed.previous_person' in body)=0 then raise exception 'No se pudo vincular la temporada anterior';end if;
  execute body;
end
$migration$;
