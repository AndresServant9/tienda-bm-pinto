-- Antigüedad vitalicia por temporada cuando no se conoce el día de la asamblea.
alter table bm_pinto.lifetime_memberships add column if not exists lifetime_since_year integer
  check (lifetime_since_year between 1900 and 9998);

alter table bm_pinto.adult_review_2627_239 alter column previous_person drop not null;

do $change$
declare
  body text := pg_get_functiondef('bm_pinto.member_directory_238(text,text,text,integer,boolean)'::regprocedure);
  shared text := $s$when r.shared and confirmed.current_person is null then 'Documento compartido'$s$;
  minor text := $s$when e.dob > (today - interval '18 years')::date and e.dobs=1 then 'no'$s$;
begin
  if position('lifetime_since_year' in body)>0 then return; end if;
  if position(shared in body)=0 or position(minor in body)=0 or position('when not coalesce(e.previous,false)' in body)=0 then
    raise exception 'Revisar la versión del censo';
  end if;
  -- La edad individual comprobada prevalece sobre la advertencia de documento compartido.
  body := replace(replace(body,minor,''),shared,minor||chr(10)||'      '||shared);
  -- El último día posible de la temporada de inicio es un límite, no una fecha de alta.
  body := replace(body,'when not coalesce(e.previous,false)',$s$
      when r.origin='lifetime' and exists(
        select 1 from bm_pinto.lifetime_memberships l
        where l.identifier_hash=r.key and btrim(l.full_name)=r.full_name
          and coalesce(l.assembly_date,make_date(l.lifetime_since_year+1,8,31))<=today-365
      ) then case when e.dobs>1 then 'Revisar fecha de nacimiento'
                  when e.dobs=0 and confirmed.current_person is null then 'Falta fecha de nacimiento'
                  else 'yes' end
      when not coalesce(e.previous,false)$s$);
  execute body;
end
$change$;
