-- 235. Mantiene el contrato del panel 189 actualizado por la 194.
-- Solo se cargan el histórico y los descuentos de la página visible.
begin;
set local lock_timeout='4s';

do $pre$
declare
 sig constant text:='public.bm_pinto_admin_member_page_189(jsonb,integer,integer)';
 actual text;
 registrada text;
begin
 select md5(replace(prosrc,E'\r\n',E'\n')) into strict actual
 from pg_proc where oid=sig::regprocedure;
 select upgraded_hash into registrada from bm_pinto.function_upgrades_194 where signature=sig for update;
 if actual not in ('34c22b0ce1b2eb1134ab401d47d4e17c','6e6f3114b6b2c98996c6069f7339a6cc')
    or (found and registrada is distinct from actual) then
   raise exception 'La consulta de socios cambió. Comprueba la versión 194 antes de aplicar la 235.';
 end if;
end;$pre$;

create or replace function public.bm_pinto_admin_member_page_189(p_filters jsonb default '{}',p_page integer default 1,p_limit integer default 20) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare f jsonb;query text;document text;begin
 perform bm_pinto.require_panel_admin_189();f:=bm_pinto.panel_filters_189(p_filters,'members');query:=btrim(coalesce(f->>'query',''));
 document:=bm_pinto.normalize_member_id(query);
 if p_page is null or p_page<1 or p_page>1000000 or p_limit is null or p_limit not between 1 and 100 then raise exception 'Revisa la página' using errcode='22023';end if;
 return (
 with all_rows as materialized(
  -- Los recuentos no requieren los descuentos ni el historico de cada solicitud.
  select r.id,r.received_at,r.kind,r.identifier_hash,r.state,r.card_state,
   case when query<>'' and coalesce(document,'') !~ '^([0-9]{8}|[XYZ][0-9]{7})[A-Z]$' then r.profile end as profile
  from bm_pinto.admin_member_rows_189 r where left(r.season,4)::integer=bm_pinto.panel_year_194(f,'membership')),filtered as materialized(
  select r.* from all_rows r where
  case coalesce(f->>'state','') when '' then r.state<>'archived' when 'card_issue' then r.state='approved' and coalesce(r.card_state,'')<>'sent' else r.state=f->>'state' end
  and (coalesce(f->>'kind','')='' or r.kind=f->>'kind')
  and (query='' or case when document~'^([0-9]{8}|[XYZ][0-9]{7})[A-Z]$' then r.identifier_hash=encode(sha256(convert_to(document,'UTF8')),'hex')
    else strpos(bm_pinto.dorsal_name(concat_ws(' ',r.profile->>'fullName',r.profile->>'email')),bm_pinto.dorsal_name(query))>0 end)),
 pages as(select least(p_page,greatest(1,ceil(count(*)::numeric/p_limit)::integer)) page,count(*) total from filtered)
 select jsonb_build_object('version',189,'season_year',bm_pinto.panel_year_194(f,'membership'),'page',pages.page,'limit',p_limit,'total',pages.total,
 'rows',(select coalesce(jsonb_agg((to_jsonb(r)-'identifier_hash')||jsonb_build_object('base_fee',bm_pinto.membership_fee_190(r.season)) order by r.received_at desc,r.id),'[]'::jsonb)
 from(select id from filtered order by received_at desc,id limit p_limit offset (pages.page-1)*p_limit) ids
 join bm_pinto.admin_member_rows_189 r on r.id=ids.id),
 'counts',(select jsonb_build_object('total',count(*),'active',count(*) filter(where state<>'archived'),
 'pending',count(*) filter(where state='pending'),'awaiting',count(*) filter(where state='awaiting'),'approved',count(*) filter(where state='approved'),
 'rejected',count(*) filter(where state='rejected'),'archived',count(*) filter(where state='archived'),
 'card_issue',count(*) filter(where state='approved' and coalesce(card_state,'')<>'sent')) from all_rows)) from pages);
end;$$;

-- La versión 194 comprueba la huella de la última definición instalada.
-- Conservamos la definición inicial y su huella. Las copias de solo esquema
-- pueden no tener el asiento original y no deben inventar uno.
update bm_pinto.function_upgrades_194 u
 set upgraded_hash=md5(replace(p.prosrc,E'\r\n',E'\n'))
 from pg_proc p
 where u.signature='public.bm_pinto_admin_member_page_189(jsonb,integer,integer)'
 and p.oid=u.signature::regprocedure
 and u.upgraded_hash is distinct from md5(replace(p.prosrc,E'\r\n',E'\n'));

commit;
