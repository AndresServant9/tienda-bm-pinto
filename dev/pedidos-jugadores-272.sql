-- Solo ensayo local. Nunca aplicar sobre la base pública.
begin;
do $$begin
 if not exists(select from auth.users where email='familia@example.test') then raise exception 'Se requiere la demo local'; end if;
end$$;

-- El entorno de demostración puede arrancar sin lote de tienda.
insert into bm_pinto.batches(is_test)
select bm_pinto.checkout_is_test()
where not exists(select from bm_pinto.batches where status='open' and is_test=bm_pinto.checkout_is_test())
on conflict do nothing;

-- Mismo criterio de titularidad que bm_pinto_my_orders, también para compras de invitado.
create or replace function public.bm_pinto_can_attach_order_272(p_path text)
returns boolean language sql stable security definer set search_path='' as $$
 select p_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(pdf|jpg|png)$'
 and exists (
  select from bm_pinto.orders o join auth.users u
   on o.buyer_account_id=u.id or (o.buyer_account_id is null and lower(btrim(o.email))=lower(btrim(u.email)))
  where u.id=auth.uid() and u.email_confirmed_at is not null
   and lower(btrim(u.email))=lower(btrim(auth.jwt()->>'email'))
   and o.id::text=split_part(p_path,'/',1)
   and o.payment_status='awaiting_transfer' and o.batch_id is null
   and not exists(select from bm_pinto.receipts r where r.order_id=o.id)
 );
$$;
revoke all on function public.bm_pinto_can_attach_order_272(text) from public,anon;
grant execute on function public.bm_pinto_can_attach_order_272(text) to authenticated;
drop policy if exists retry_own_order_272 on storage.objects;
create policy retry_own_order_272 on storage.objects for insert to authenticated
 with check(bucket_id='bm-pinto-justificantes' and owner_id=auth.uid()::text
 and public.bm_pinto_can_attach_order_272(name));

create or replace function public.bm_pinto_attach_order_272(p_order uuid,p_path text)
returns void language plpgsql security definer set search_path='' as $$
declare obj storage.objects; mime text; bytes bigint;
begin
 if split_part(p_path,'/',1) is distinct from p_order::text or public.bm_pinto_can_attach_order_272(p_path) is not true
 then raise exception 'Pedido no disponible' using errcode='42501';end if;
 perform 1 from bm_pinto.orders where id=p_order for update;
 if not found or public.bm_pinto_can_attach_order_272(p_path) is not true then
  raise exception 'Pedido no disponible' using errcode='42501';end if;
 select * into obj from storage.objects where bucket_id='bm-pinto-justificantes' and name=p_path and owner_id=auth.uid()::text;
 mime:=obj.metadata->>'mimetype';bytes:=(obj.metadata->>'size')::bigint;
 if mime is null or mime not in ('application/pdf','image/jpeg','image/png') or bytes is null or bytes not between 1 and 10485760 then
  raise exception 'Archivo inválido';end if;
 insert into bm_pinto.receipts(order_id,object_path,mime_type,byte_size) values(p_order,p_path,mime,bytes);
 update bm_pinto.orders set payment_status='receipt_received' where id=p_order;
 insert into bm_pinto.audit_events(actor_id,order_id,action) values(auth.uid(),p_order,'order_receipt_from_history');
end;$$;
revoke all on function public.bm_pinto_attach_order_272(uuid,text) from public,anon;
grant execute on function public.bm_pinto_attach_order_272(uuid,text) to authenticated;

create or replace function bm_pinto.permission_label_272(answer text, exempt boolean)
returns text language sql immutable set search_path='' as $$
 select case when exempt then 'No aplica' when lower(trim(answer)) in ('sí','si','true') then 'Sí'
 when lower(trim(answer)) in ('no','false') then 'No' else 'Sin constancia' end
$$;
revoke all on function bm_pinto.permission_label_272(text,boolean) from public,anon,authenticated;

CREATE OR REPLACE FUNCTION public.bm_pinto_player_data_205(p_filters jsonb, p_columns text[] DEFAULT ARRAY['name'::text, 'birth'::text, 'team_name'::text, 'player_document'::text, 'email'::text, 'contact_role'::text], p_offset integer DEFAULT 0, p_limit integer DEFAULT 25, p_export text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare f jsonb;result jsonb;row_total integer;begin
 perform bm_pinto.require_management_204();
 f:=bm_pinto.player_data_filters_205(p_filters-array['images','transport','outings']);
 if exists(select from jsonb_each_text(p_filters) where key in ('images','transport','outings')
  and coalesce(value,'') not in ('','Sí','No','Sin constancia','No aplica')) then
  raise exception 'Autorización no válida' using errcode='PT422';end if;
 f:=f||jsonb_build_object('images',coalesce(p_filters->>'images',''),'transport',coalesce(p_filters->>'transport',''),'outings',coalesce(p_filters->>'outings',''));
 if p_offset is null or p_offset<0 or p_limit is null or p_limit not between 1 and 100
  or p_columns is null or cardinality(p_columns) not between 1 and 25 or array_position(p_columns,null) is not null
  or not p_columns<@array['name','birth','team_name','category','division','dorsal','player_document','guardian_name','guardian_document','email','phone','contact_name','contact_role','extra_guardian_name','extra_guardian_document','extra_guardian_email','extra_guardian_phone','archive_document','document_note','season','source','state','images','transport','outings']::text[]
  or (select count(distinct c) from unnest(p_columns)c)<>cardinality(p_columns)
  or (p_export is not null and p_export not in('csv','table','column'))
  or (p_export='column' and cardinality(p_columns)<>1)
 then raise exception 'Revisa las columnas o la página.' using errcode='PT422';end if;
 with players as (
  select s.*,coalesce(d.details->'players'->s.player_index->'authorizations',h.profile->'authorizations') as answers,
   s.birth>=date '1900-01-01' and s.birth<=coalesce((r.received_at at time zone 'Europe/Madrid')::date,
     make_date(left(s.season,4)::int,7,1))-interval '18 years' as adult
  from bm_pinto.player_data_filtered_205(f) s
  left join bm_pinto.registration_tests r on r.id=s.registration_id
  left join bm_pinto.registration_test_details d on d.registration_id=s.registration_id
  left join bm_pinto.registration_history h on h.source_row=s.history_row and h.season=s.season and h.is_current
 ), permissions as (
  select p.*,bm_pinto.permission_label_272(answers->>'images',false) images,
   bm_pinto.permission_label_272(answers->>'transport',adult) transport,
   bm_pinto.permission_label_272(answers->>'outings',adult) outings from players p
 ), filtered as materialized(
  select * from permissions where (f->>'images'='' or images=f->>'images')
   and (f->>'transport'='' or transport=f->>'transport')
   and (f->>'outings'='' or outings=f->>'outings')
 ),
 page as(select * from filtered order by bm_pinto.dorsal_name(name),key limit case when p_export is null then p_limit else 10001 end offset case when p_export is null then p_offset else 0 end)
 select jsonb_build_object('total',(select count(*) from filtered),'offset',case when p_export is null then p_offset else 0 end,'columns',to_jsonb(p_columns),
  'rows',coalesce((select jsonb_agg(jsonb_build_object('key',s.key,'player_id',s.player_id,'registration_id',s.registration_id,'player_index',s.player_index,'history_row',s.history_row)
    ||(select jsonb_object_agg(c,to_jsonb(s)->c) from unnest(p_columns)c) order by bm_pinto.dorsal_name(s.name),s.key) from page s),'[]')) into result;
 row_total:=(result->>'total')::integer;
 if p_export is not null then
  if row_total>10000 then raise exception 'Acota el filtro a un máximo de 10.000 jugadores para exportar.' using errcode='PT422';end if;
  insert into bm_pinto.player_data_exports_205(actor_id,action,filters,columns,row_count)
  values(auth.uid(),p_export,(f-'query')||jsonb_build_object('has_search',f->>'query'<>''),p_columns,row_total);
 end if;
 return result;
end;$function$;
notify pgrst,'reload schema';
commit;
