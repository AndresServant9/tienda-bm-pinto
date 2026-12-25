-- Páginas privadas del panel y exportación completa solicitada expresamente.
begin;
create or replace function bm_pinto.require_panel_admin_189() returns void
language plpgsql stable set search_path='' as $$begin
 perform bm_pinto.verified_family_user();
 if public.bm_pinto_is_admin() is distinct from true then raise exception 'Acceso reservado al club' using errcode='42501';end if;
end;$$;

create or replace function bm_pinto.panel_filters_189(p jsonb,kind text) returns jsonb
language plpgsql immutable set search_path='' as $$
declare k text;v jsonb;allowed text[];
begin
 allowed:=case when kind='registrations' then array['reference','team','category','kit','account','from','until','state','mode','due'] else array['query','state','kind'] end;
 if p is null or jsonb_typeof(p)<>'object' or p-allowed<>'{}'::jsonb then raise exception 'Revisa los filtros' using errcode='22023';end if;
 for k,v in select * from jsonb_each(p) loop
  if jsonb_typeof(v)<>'string' or length(v#>>'{}')>200 then raise exception 'Revisa el filtro %',k using errcode='22023';end if;
 end loop;
 if kind='registrations' then
  if coalesce(p->>'state','') not in('','pending','in_review','confirmed','settled','agreement_pending')
   or coalesce(p->>'mode','') not in('','single','split','agreement','demand')
   or coalesce(p->>'due','') not in('','overdue','next7') or coalesce(p->>'account','') not in('','linked','unlinked')
   or coalesce(p->>'kit','') not in('','owned','needed') then raise exception 'Revisa los filtros' using errcode='22023';end if;
  if nullif(p->>'from','')::date>nullif(p->>'until','')::date then raise exception 'La fecha inicial debe ser anterior a la final' using errcode='22023';end if;
 else
  if coalesce(p->>'state','') not in('','pending','awaiting','approved','rejected','archived','card_issue')
   or coalesce(p->>'kind','') not in('','new','renew') then raise exception 'Revisa los filtros de socios' using errcode='22023';end if;
 end if;
 return p;
end;$$;

create or replace function bm_pinto.panel_team_189(p jsonb) returns text language sql immutable set search_path='' as $$
 select case p->>'team' when 'national' then 'Primera Nacional masculino' when 'territorial' then 'Territorial masculino'
 else (p->>'category')||case p->>'division' when 'male' then ' masculino' when 'female' then ' femenino' else ' · Rama sin especificar' end end;
$$;
create or replace function bm_pinto.panel_player_matches_189(p jsonb,f jsonb) returns boolean language sql immutable set search_path='' as $$
 select (coalesce(f->>'team','')='' or bm_pinto.panel_team_189(p)=f->>'team')
 and (coalesce(f->>'category','')='' or p->>'category'=f->>'category')
 and (coalesce(f->>'kit','')='' or p->'hasKit'=to_jsonb(f->>'kit'='owned'));
$$;
create or replace function bm_pinto.panel_due_189(p jsonb,f text,today date) returns boolean language sql immutable set search_path='' as $$
 select coalesce(f,'')='' or (p->>'status'='pending' and nullif(p->>'due_on','') is not null
 and case when f='overdue' then (p->>'due_on')::date<today else (p->>'due_on')::date between today and today+7 end);
$$;
create or replace view bm_pinto.admin_registration_rows_189 as
 select r.id,r.received_at,r.summary,o.user_id is not null as account_linked,u.email as account_email,
 public.bm_pinto_registration_test_payments(r.id) as payment_flags
 from bm_pinto.registration_tests r left join bm_pinto.registration_test_owners o on o.registration_id=r.id
 left join auth.users u on u.id=o.user_id;

create or replace function bm_pinto.panel_registration_matches_189(r bm_pinto.admin_registration_rows_189,f jsonb,today date) returns boolean
language sql immutable set search_path='' as $$
 select (coalesce(f->>'reference','')='' or strpos(lower('INS-'||r.id),regexp_replace(lower(btrim(f->>'reference')),'^ins-prueba-','ins-'))>0
  or strpos(lower(coalesce(r.account_email,'')),lower(btrim(f->>'reference')))>0
  or exists(select 1 from jsonb_array_elements(r.summary->'players') p where strpos(bm_pinto.dorsal_name(p->>'name'),bm_pinto.dorsal_name(f->>'reference'))>0))
 and (coalesce(f->>'account','')='' or r.account_linked=(f->>'account'='linked'))
 and (nullif(f->>'from','') is null or (r.received_at at time zone 'Europe/Madrid')::date>=(f->>'from')::date)
 and (nullif(f->>'until','') is null or (r.received_at at time zone 'Europe/Madrid')::date<=(f->>'until')::date)
 and exists(select 1 from jsonb_array_elements(r.summary->'players') p where bm_pinto.panel_player_matches_189(p,f))
 and case coalesce(f->>'state','') when '' then true when 'settled' then (r.payment_flags->>'confirmed')::numeric>0 and (r.payment_flags->>'pending')::numeric=0 and (r.payment_flags->>'in_review')::numeric=0
  when 'agreement_pending' then coalesce((r.payment_flags->>'agreement_pending')::boolean,false)
  else coalesce((r.payment_flags->>(f->>'state'))::numeric,0)>0 end
 and (coalesce(f->>'mode','')='' or r.payment_flags->>'mode'=f->>'mode')
 and (coalesce(f->>'due','')='' or exists(select 1 from jsonb_array_elements(r.payment_flags->'installments') p where bm_pinto.panel_due_189(p,f->>'due',today)));
$$;
create or replace function bm_pinto.panel_registration_json_189(r bm_pinto.admin_registration_rows_189) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object('id',r.id,'received_at',r.received_at,'summary',r.summary,'payment_flags',r.payment_flags,
  'account_linked',r.account_linked,'account_email',r.account_email,'dorsals',
  (select coalesce(jsonb_agg(jsonb_build_object('player_index',d.player_index,'number',d.number)),'[]'::jsonb)
  from bm_pinto.registration_dorsals d where d.registration_id=r.id));
$$;

create or replace function public.bm_pinto_admin_registration_page_189(p_filters jsonb default '{}',p_page integer default 1,p_limit integer default 20) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare f jsonb;today date:=(now() at time zone 'Europe/Madrid')::date;
begin
 perform bm_pinto.require_panel_admin_189();f:=bm_pinto.panel_filters_189(p_filters,'registrations');
 if p_page is null or p_page<1 or p_page>1000000 or p_limit is null or p_limit not between 1 and 100 then raise exception 'Revisa la página' using errcode='22023';end if;
 return (
 with all_rows as materialized(select * from bm_pinto.admin_registration_rows_189),
 filtered as materialized(select r.* from all_rows r where bm_pinto.panel_registration_matches_189(r,f,today)),
 pages as(select least(p_page,greatest(1,ceil(count(*)::numeric/p_limit)::integer)) page,count(*) total from filtered),
 kits as(select p from filtered r cross join lateral jsonb_array_elements(r.summary->'players') p
  where p->'hasKit'='false'::jsonb and bm_pinto.panel_player_matches_189(p,f))
 select jsonb_build_object('version',189,'page',pages.page,'limit',p_limit,'total',pages.total,
 'rows',(select coalesce(jsonb_agg(bm_pinto.panel_registration_json_189(r) order by r.received_at desc,r.id),'[]'::jsonb)
  from(select * from filtered order by received_at desc,id limit p_limit offset (pages.page-1)*p_limit)r),
 'totals',(select jsonb_build_object('confirmed',coalesce(sum((payment_flags->>'confirmed')::numeric),0),
  'in_review',coalesce(sum((payment_flags->>'in_review')::numeric),0),'pending',coalesce(sum((payment_flags->>'pending')::numeric),0)) from filtered),
 'tasks',(select jsonb_build_object('review',count(*) filter(where (payment_flags->>'in_review')::numeric>0),
  'overdue',count(*) filter(where exists(select 1 from jsonb_array_elements(payment_flags->'installments') p where bm_pinto.panel_due_189(p,'overdue',today))),
  'unlinked',count(*) filter(where not account_linked)) from all_rows),
 'options',jsonb_build_object('teams',(select coalesce(jsonb_agg(t order by t),'[]'::jsonb) from(select distinct bm_pinto.panel_team_189(p) t from all_rows r cross join lateral jsonb_array_elements(r.summary->'players')p)x),
  'categories',(select coalesce(jsonb_agg(c order by c),'[]'::jsonb) from(select distinct p->>'category' c from all_rows r cross join lateral jsonb_array_elements(r.summary->'players')p)x)),
 'kits',(select jsonb_build_object('total',count(*),'exportable',count(*) filter(where p->'equipment' is not null and p->'equipment'<>'null'::jsonb),
  'fitted',count(*) filter(where p->'equipment'->'fitted'='true'::jsonb)) from kits),
 'has_installments',exists(select 1 from filtered r cross join lateral jsonb_array_elements(r.payment_flags->'installments')p where bm_pinto.panel_due_189(p,f->>'due',today))) from pages);
end;$$;

create or replace function public.bm_pinto_admin_registration_export_189(p_filters jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare f jsonb;begin
 perform bm_pinto.require_panel_admin_189();f:=bm_pinto.panel_filters_189(p_filters,'registrations');
 -- Una sola sentencia conserva una instantánea coherente, sin saltar filas entre lotes.
 return (select coalesce(jsonb_agg(bm_pinto.panel_registration_json_189(r) order by r.received_at desc,r.id),'[]'::jsonb)
  from bm_pinto.admin_registration_rows_189 r where bm_pinto.panel_registration_matches_189(r,f,(now() at time zone 'Europe/Madrid')::date));
end;$$;

create or replace view bm_pinto.admin_member_rows_189 as
 select r.id,r.received_at,r.kind,r.season,r.identifier_hash,
 case when r.kind='renew' then jsonb_build_object('fullName',previous.profile->>'fullName','email',previous.profile->>'email') else r.profile end as profile,
 r.approved_at,r.rejected_at,r.awaiting_receipt,r.is_campaign,
 case when r.is_campaign then delivery.state else r.card_state end as card_state,a.archived_at,
 coalesce(discounts.membership_discount,0) as membership_discount,coalesce(discounts.installment_discount,0) as installment_discount,
 previous.profile is not null as previous_member,
 case when a.archived_at is not null then 'archived' when r.rejected_at is not null then 'rejected' when r.approved_at is not null then 'approved' when r.awaiting_receipt then 'awaiting' else 'pending' end as state
 from bm_pinto.membership_test_requests r
 left join lateral(select bm_pinto.renewal_member_profile(r.identifier_hash) profile offset 0)previous on true
 left join bm_pinto.membership_card_deliveries delivery on delivery.request_id=r.id
 left join bm_pinto.membership_request_archives a on a.request_id=r.id
 left join lateral(select sum(amount) filter(where target='membership') membership_discount,sum(amount) filter(where target='installment') installment_discount
  from bm_pinto.membership_test_child_discounts where request_id=r.id)discounts on true
 where r.season=(select start_year::text||'/'||(start_year+1)::text from bm_pinto.campaign_release_state where singleton);

create or replace function public.bm_pinto_admin_member_page_189(p_filters jsonb default '{}',p_page integer default 1,p_limit integer default 20) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare f jsonb;query text;document text;begin
 perform bm_pinto.require_panel_admin_189();f:=bm_pinto.panel_filters_189(p_filters,'members');query:=btrim(coalesce(f->>'query',''));
 document:=bm_pinto.normalize_member_id(query);
 if p_page is null or p_page<1 or p_page>1000000 or p_limit is null or p_limit not between 1 and 100 then raise exception 'Revisa la página' using errcode='22023';end if;
 return (
 with all_rows as materialized(select * from bm_pinto.admin_member_rows_189),filtered as materialized(
  select r.* from all_rows r where
  case coalesce(f->>'state','') when '' then r.state<>'archived' when 'card_issue' then r.state='approved' and coalesce(r.card_state,'')<>'sent' else r.state=f->>'state' end
  and (coalesce(f->>'kind','')='' or r.kind=f->>'kind')
  and (query='' or case when document~'^([0-9]{8}|[XYZ][0-9]{7})[A-Z]$' then r.identifier_hash=encode(sha256(convert_to(document,'UTF8')),'hex')
    else strpos(bm_pinto.dorsal_name(concat_ws(' ',r.profile->>'fullName',r.profile->>'email')),bm_pinto.dorsal_name(query))>0 end)),
 pages as(select least(p_page,greatest(1,ceil(count(*)::numeric/p_limit)::integer)) page,count(*) total from filtered)
 select jsonb_build_object('version',189,'page',pages.page,'limit',p_limit,'total',pages.total,
 'rows',(select coalesce(jsonb_agg(to_jsonb(r)-'identifier_hash' order by r.received_at desc,r.id),'[]'::jsonb)
 from(select * from filtered order by received_at desc,id limit p_limit offset (pages.page-1)*p_limit)r),
 'counts',(select jsonb_build_object('total',count(*),'active',count(*) filter(where state<>'archived'),
 'pending',count(*) filter(where state='pending'),'awaiting',count(*) filter(where state='awaiting'),'approved',count(*) filter(where state='approved'),
 'rejected',count(*) filter(where state='rejected'),'archived',count(*) filter(where state='archived'),
 'card_issue',count(*) filter(where state='approved' and coalesce(card_state,'')<>'sent')) from all_rows)) from pages);
end;$$;

create or replace function public.bm_pinto_admin_validate_member_189(p_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$begin
 perform bm_pinto.require_panel_admin_189();
 return public.bm_pinto_review_membership_test(p_id,true)-'file'-'mime';
end;$$;
create or replace function public.bm_pinto_admin_archive_member_189(p_id uuid,p_archived boolean) returns jsonb
language plpgsql security definer set search_path='' as $$begin
 perform bm_pinto.require_panel_admin_189();
 if p_id is null or p_archived is null then raise exception 'Revisa la solicitud' using errcode='22023';end if;
 -- La operación existente conserva las restricciones y la auditoría; solo se recorta su respuesta.
 return (select value from jsonb_array_elements(public.bm_pinto_manage_membership_requests(p_id,p_archived)) value where value->>'id'=p_id::text);
end;$$;

revoke all on bm_pinto.admin_registration_rows_189,bm_pinto.admin_member_rows_189 from public,anon,authenticated;
revoke all on function bm_pinto.require_panel_admin_189(),bm_pinto.panel_filters_189(jsonb,text),bm_pinto.panel_team_189(jsonb),bm_pinto.panel_player_matches_189(jsonb,jsonb),bm_pinto.panel_due_189(jsonb,text,date),bm_pinto.panel_registration_matches_189(bm_pinto.admin_registration_rows_189,jsonb,date),bm_pinto.panel_registration_json_189(bm_pinto.admin_registration_rows_189) from public,anon,authenticated;
revoke all on function public.bm_pinto_admin_registration_page_189(jsonb,integer,integer),public.bm_pinto_admin_registration_export_189(jsonb),public.bm_pinto_admin_member_page_189(jsonb,integer,integer),public.bm_pinto_admin_validate_member_189(uuid),public.bm_pinto_admin_archive_member_189(uuid,boolean) from public,anon,authenticated;
grant execute on function public.bm_pinto_admin_registration_page_189(jsonb,integer,integer),public.bm_pinto_admin_registration_export_189(jsonb),public.bm_pinto_admin_member_page_189(jsonb,integer,integer),public.bm_pinto_admin_validate_member_189(uuid),public.bm_pinto_admin_archive_member_189(uuid,boolean) to authenticated;
notify pgrst,'reload schema';
commit;
