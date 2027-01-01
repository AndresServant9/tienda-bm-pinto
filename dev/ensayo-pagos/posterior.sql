do $$
begin
 if exists(select from initial_fees f cross join lateral (select bm_pinto.registration_membership_payment_plan(f.id) as curr) v where f.plan->'total' is distinct from curr->'total' or f.plan->'pending' is distinct from curr->'pending' or f.plan->'in_review' is distinct from curr->'in_review' or f.plan->'confirmed' is distinct from curr->'confirmed') then raise exception 'Cuotas alteradas';end if;
 if exists(select from initial_activities f where not (bm_pinto.activity_balance_200(f.id) @> f.balance)) then raise exception 'Saldos de actividades alterados';end if;
 if exists((select * from initial_refs except select id,reference,payment_status from bm_pinto.orders) union all (select id,reference,payment_status from bm_pinto.orders except select * from initial_refs)) then raise exception 'Pedidos alterados';end if;
 if exists((select * from initial_files except select id,name,bucket_id,metadata from storage.objects) union all (select id,name,bucket_id,metadata from storage.objects except select * from initial_files)) then raise exception 'Justificantes alterados';end if;
 if exists((select * from initial_archive except select * from archivo.fuentes) union all (select * from archivo.fuentes except select * from initial_archive)) then raise exception 'Archivo alterado';end if;
 if exists(select from bm_pinto.pagos_271) or exists(select from bm_pinto.payment_changes_275) then raise exception 'Pagos de ejemplo';end if;
end $$;
select 'OK saldos, pedidos, objetos, archivo', (select count(*) from initial_fees),(select count(*) from initial_activities),(select count(*) from initial_refs),(select count(*) from initial_files),(select count(*) from initial_archive);
do $$
begin
 if exists(select from pg_proc p join pg_namespace n on n.oid=p.pronamespace
           where n.nspname in ('public','bm_pinto') and proname ~ '_(271|272|275|278)$'
           and (has_function_privilege('anon',p.oid,'execute')
           or (prosecdef and not coalesce(proconfig,'{}') @> array['search_path=""'])))
 then raise exception 'Revisar permisos y rutas de funciones'; end if;
 if exists(select from pg_class c where relnamespace='bm_pinto'::regnamespace
           and relname in ('pagos_271','payment_changes_275') and
           (not relrowsecurity or has_table_privilege('anon',c.oid,'select,insert,update,delete')
           or has_table_privilege('authenticated',c.oid,'select,insert,update,delete')))
 then raise exception 'Revisar acceso directo a pagos';end if;
 if exists(select from bm_pinto.activities_200 where allow_partial is distinct from true) then
    raise exception 'Cambió la política por defecto'; end if;
end $$;
