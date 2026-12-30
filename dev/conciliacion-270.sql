-- Ejecutar solo en ensayo_pinto_267b, después de la migración dentro de BEGIN/ROLLBACK.
do $$
declare
 code text; bank text; old_ref text; saved jsonb; issued jsonb; stamp bigint;
 payload jsonb:='{"recipient":"Ejemplo","email":"cliente@example.test","phone":"600000000","checkout_live":true,"expected_total_cents":5200,"items":[{"id":6,"data":{"qty":1,"size":"M"}}]}';
begin
 if current_database()<>'ensayo_pinto_267b' then raise exception 'Solo entorno de ensayo';end if;
 insert into bm_pinto.checkout_settings(id,live) values(true,true) on conflict(id) do update set live=true;
 with p as (insert into bm_pinto.products(code,name) values('DEMO270','Ejemplo') returning id)
 insert into bm_pinto.test_catalog select 6,id,'Ejemplo',5200,5000 from p;
 for i in 1..2 loop
   stamp:=floor(extract(epoch from clock_timestamp()));
   select public.bm_pinto_start_checkout_267(repeat('e',64),repeat('c',64),stamp,
      encode(extensions.hmac('start:'||stamp||':'||repeat('e',64)||':'||repeat('c',64),decrypted_secret,'sha256'),'hex'))
      into issued from vault.decrypted_secrets where name='CHECKOUT_SECRET_267';
   code:=issued->>'code';
   bank:=issued->>'payment_reference';
   assert bank ~ '^T-[0-9]{6,19}$';
   old_ref:='BMP-'||upper(left(encode(sha256(convert_to(code,'UTF8')),'hex'),16));
   begin
     perform public.bm_pinto_create_guest_test_order(code,payload||'{"transfer_reference":"T-000000"}');
     raise exception 'Aceptó una referencia ajena';
   exception when others then
     if sqlerrm not like 'Actualiza la tienda%' then raise; end if;
   end;
   payload:=payload||jsonb_build_object('transfer_reference',case when i=1 then bank else old_ref end);
   saved:=public.bm_pinto_create_guest_test_order(code,payload);
   assert saved->>'transfer_reference'=payload->>'transfer_reference';
   assert saved=public.bm_pinto_create_guest_test_order(code,payload);
   assert exists(select from bm_pinto.orders where id=(saved->>'id')::uuid and transfer_reference=payload->>'transfer_reference' and total_cents=5200);
 end loop;
 assert not has_function_privilege('anon','public.bm_pinto_store_receipts_270(uuid)','execute');
end $$;
