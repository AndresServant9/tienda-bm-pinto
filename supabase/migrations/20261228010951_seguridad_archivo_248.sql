-- Ejecutar dentro de una transacción. Solo el propietario mediante las funciones
-- controladas necesita acceder a las tablas. Sin políticas, RLS deniega por defecto.
set local lock_timeout='3s';
alter table archivo.cierres enable row level security;
alter table archivo.documentos enable row level security;
alter table archivo.lotes enable row level security;
alter table archivo.copias enable row level security;
alter table archivo.eventos enable row level security;
alter table archivo.asignaciones enable row level security;
do $$
begin
 if exists(select from pg_policies where schemaname='archivo') then
  raise exception 'Revisar políticas existentes antes de continuar';
 end if;
 if exists(select from pg_class c cross join (values ('anon'),('authenticated'),('service_role')) r(nombre)
 where relnamespace='archivo'::regnamespace and relkind='r' and
 (not relrowsecurity or has_schema_privilege(r.nombre,'archivo','usage') or
 has_any_column_privilege(r.nombre,c.oid,'select,insert,update,references') or
 has_table_privilege(r.nombre,c.oid,'delete,truncate,trigger'))) then
  raise exception 'Revisar permisos directos del archivo';
 end if;
end $$;
