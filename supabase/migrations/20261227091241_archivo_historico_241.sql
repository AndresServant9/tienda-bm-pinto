-- 241. Archivar ocho copias históricas de Pinto sin borrar datos.
do $archivo13$
declare
  destino text := 'archivar';
  nombres constant text[] := array[
    'campaign_function_backup_190',
    'coach_roster180_backup',
    'family162_function_backup',
    'function_backup_20261120',
    'membership164_function_backup',
    'player163_function_backup',
    'release161_backup',
    'membership_legacy_enrichment_backup_20261130'
  ];
  origen text; archivo text; nombre text; tabla oid; num int; iniciales int;
  ruta text := current_setting('search_path');
begin
  if current_user<>'postgres' or to_regnamespace('bm_pinto_backup') is null
    or to_regclass('bm_pinto.adult_review_2627_239') is null
    or to_regprocedure('public.bm_pinto_member_directory_238(text,text,text,integer,boolean)') is null then
    raise exception 'Revisar el entorno antes de continuar';
  end if;
  perform set_config('lock_timeout','3s',true);
  perform set_config('search_path','pg_catalog',true);
  if not pg_try_advisory_xact_lock(13130712) then raise exception 'Otro cambio de archivo en curso';end if;
  if destino='archivar' then origen:='bm_pinto';archivo:='bm_pinto_backup';
  else origen:='bm_pinto_backup';archivo:='bm_pinto'; end if;
  if exists(select from pg_roles where rolname in ('anon','authenticated','service_role','authenticator')
          and has_schema_privilege(oid,'bm_pinto_backup','USAGE,CREATE')) then
    raise exception 'Hay accesos al archivo que requieren revisión';
  end if;
  select count(*) into iniciales from pg_tables where schemaname='bm_pinto_backup';
  select count(*) into num from pg_tables where schemaname=origen and tablename=any(nombres);
  if num not in (0,8) or (select count(*) from pg_tables where schemaname=archivo and tablename=any(nombres))<>8-num then
    raise exception 'Migración parcial o tablas duplicadas';
  end if;
  if iniciales<>(case when archivo='bm_pinto_backup' then 12-(num) else 4+num end) then raise exception 'Archivo inesperado'; end if;
  if num=8 then
    foreach nombre in array nombres loop
      execute format('lock table %I.%I in access exclusive mode nowait',origen,nombre);
    end loop;
    foreach nombre in array nombres loop
      tabla:=to_regclass(format('%I.%I',origen,nombre));
      if not exists(select from pg_class where oid=tabla and relkind='r' and relrowsecurity and relowner=current_user::regrole)
       or exists(select from pg_constraint where confrelid=tabla or (conrelid=tabla and contype='f'))
       or exists(select from pg_depend where refclassid='pg_class'::regclass and refobjid=tabla
                     and classid in('pg_rewrite'::regclass,'pg_proc'::regclass))
       or exists(select from pg_trigger where tgrelid=tabla and not tgisinternal)
       or exists(select from pg_proc where pronamespace in ('bm_pinto'::regnamespace,'public'::regnamespace)
                  and strpos(lower(prosrc),nombre)>0) then
         raise exception 'Revisar dependencias de %',nombre;
      end if;
      execute format('alter table %I.%I set schema %I',origen,nombre,archivo);
      if to_regclass(format('%I.%I',archivo,nombre)) is distinct from tabla then
        raise exception 'No se ha conservado la tabla %',nombre;
      end if;
    end loop;
  end if;
  if exists(select from pg_class c cross join pg_roles r
           where c.relnamespace='bm_pinto_backup'::regnamespace and c.relkind in('r','p')
             and r.rolname in ('anon','authenticated','authenticator','service_role')
             and (not c.relrowsecurity or has_table_privilege(r.oid,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER'))) then
    raise exception 'Revisar privilegios del archivo';
  end if;
  if (select count(*) from pg_tables where schemaname='bm_pinto')<>(case when destino='archivar' then 108 else 116 end)
    or (select count(*) from pg_tables where schemaname='bm_pinto_backup')<>iniciales+(case when destino='archivar' then num else -num end)
    or (select count(*) from pg_tables where schemaname=archivo and tablename=any(nombres))<>8 then
    raise exception 'Recuentos de archivo incoherentes';
  end if;
  perform set_config('search_path',ruta,true);
end;
$archivo13$;
