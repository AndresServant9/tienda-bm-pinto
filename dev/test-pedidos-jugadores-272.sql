-- Ejecutar solo en Docker. Datos y metadatos de ensayo dentro de una transacción.
begin;
do $$
declare
 f jsonb; a jsonb; o uuid; path text; ok boolean; res jsonb; filters jsonb; original integer;
begin
 select jsonb_build_object('sub',id,'email',email,'role','authenticated') into strict f from auth.users where email='familia@example.test';
 select jsonb_build_object('sub',id,'email',email,'role','authenticated') into strict a from auth.users where email='admin@example.test';
 perform set_config('request.jwt.claims',a::text,true);
 filters:=jsonb_build_object('season','2026/2027','state','all');
 res:=public.bm_pinto_player_data_205(filters,array['images','outings','transport']);
 original:=(res->>'total')::integer;
 if original=0 then raise exception 'Falta la muestra'; end if;
 res:=public.bm_pinto_player_data_205(filters||'{"images":"Sí","transport":"Sí","outings":"Sí"}',array['images','outings','transport'],0,1,'csv');
 if exists(select from jsonb_array_elements(res->'rows') x where x @> '{"images":"Sí","transport":"Sí","outings":"Sí"}'::jsonb is not true)
 or (res->>'total')::int<>jsonb_array_length(res->'rows') then raise exception 'Exportación incorrecta';end if;
 if (select sum((public.bm_pinto_player_data_205(filters||jsonb_build_object('transport',v))->>'total')::int)
 from unnest(array['Sí','No','Sin constancia','No aplica']) v)<>original then raise exception 'Partición incorrecta';end if;
 if bm_pinto.permission_label_272(null,false)<>'Sin constancia' or bm_pinto.permission_label_272('Sí',true)<>'No aplica'
 or bm_pinto.permission_label_272('No',false)<>'No' then raise exception 'Etiquetas';end if;
 select order_id into o from public.bm_pinto_my_orders() where payment_status='confirmed' limit 1;
 if o is not null and public.bm_pinto_can_attach_order_272(o||'/'||gen_random_uuid()||'.pdf') then raise exception 'Pedido cerrado';end if;
 insert into bm_pinto.orders(reference,idempotency_key,recipient,email,phone,tariff,total_cents,is_test)
 values('DEMO-272',gen_random_uuid(),'Demo 272','familia@example.test','000000000','regular',5700,true) returning id into o;
 perform set_config('test.order_id',o::text,true);
 path:=o||'/'||gen_random_uuid()||'.pdf';
 perform set_config('test.receipt',path,true);
 if public.bm_pinto_can_attach_order_272(path) then raise exception 'Acceso de otra cuenta';end if;
 perform set_config('request.jwt.claims',f::text,true);
 ok:=false;
 begin perform public.bm_pinto_player_data_205(filters);exception when insufficient_privilege then ok:=true;end;
 if not ok then raise exception 'Directorio abierto a familia';end if;
end$$;
set local role authenticated;
insert into storage.objects(bucket_id,name,owner_id,metadata)
values('bm-pinto-justificantes',current_setting('test.receipt'),auth.uid()::text,'{"mimetype":"application/pdf","size":300}');
select public.bm_pinto_attach_order_272(current_setting('test.order_id')::uuid,current_setting('test.receipt'));
do $$
declare o uuid:=current_setting('test.order_id');blocked boolean:=false;
begin
 if not exists(select from public.bm_pinto_my_orders() where order_id=o and payment_status='receipt_received') then raise exception 'Estado';end if;
 begin perform public.bm_pinto_attach_order_272(o,current_setting('test.receipt'));exception when insufficient_privilege then blocked:=true;end;
 if not blocked then raise exception 'Duplicado';end if;
end$$;
rollback;
