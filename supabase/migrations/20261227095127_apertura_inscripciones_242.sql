-- La ventana es móvil y cuenta inscripciones guardadas, no jugadores ni intentos.
-- No cambiar la reserva de dorsales, el orden de bloqueos ni los permisos de las funciones.
do $migration$
declare
  submit_sql text := replace(pg_get_functiondef('public.bm_pinto_submit_registration_test(uuid,jsonb)'::regprocedure),chr(13),'');
  receipt_sql text := replace(pg_get_functiondef('public.bm_pinto_submit_owned_registration_with_receipt(uuid,jsonb,text)'::regprocedure),chr(13),'');
  member_sql text := replace(pg_get_functiondef('public.bm_pinto_check_public_member(text)'::regprocedure),chr(13),'');
  old_clock constant text := $s$date_trunc('minute', statement_timestamp())$s$;
  new_clock constant text := $s$date_trunc('second', statement_timestamp())$s$;
  old_quota constant text := $s$attempts = case when quota.minute_start < excluded.minute_start then 1
                      else quota.attempts + 1 end
  where quota.minute_start < excluded.minute_start or quota.attempts < 60$s$;
  -- El contador guarda el consumo pendiente. Mantener el nombre de la columna
  -- permite reutilizar la fila privada, sin guardar identificadores de familias.
  new_quota constant text := $s$attempts = greatest(0, quota.attempts -
        least(200, greatest(0, extract(epoch from (excluded.minute_start - quota.minute_start))))::integer) + 1
  where quota.attempts < 200 or excluded.minute_start > quota.minute_start$s$;
  old_limit constant text := $old$if (select count(*) from bm_pinto.registration_tests where received_at >= now() - interval '1 hour') >= 40 then
    raise exception 'Limite temporal de inscripciones de prueba alcanzado';
  end if;$old$;
  new_limit constant text := $new$-- Ya se ha comprobado el reintento bajo el bloqueo de alta 27082027.
  declare
    account_id constant uuid := auth.uid();
    checked_at constant timestamptz := clock_timestamp();
    window_start constant timestamptz := checked_at - interval '1 hour';
    account_limit constant integer := 10;
    club_limit constant integer := 400;
    account_cutoff timestamptz;
    club_cutoff timestamptz;
    wait_minutes integer;
  begin
    select r.received_at into account_cutoff
      from bm_pinto.registration_test_owners o
      join bm_pinto.registration_tests r on r.id = o.registration_id
      where o.user_id = account_id and r.received_at > window_start
      order by r.received_at desc offset (account_limit - 1) limit 1;
    select r.received_at into club_cutoff from bm_pinto.registration_tests r
      where r.received_at > window_start
      order by r.received_at desc offset (club_limit - 1) limit 1;
    if account_cutoff is not null or club_cutoff is not null then
      wait_minutes := greatest(1, ceil(extract(epoch from
        (greatest(account_cutoff,club_cutoff) - window_start)) / 60)::integer);
      raise sqlstate 'PT429' using
        message = case when account_cutoff is not null then 'Límite horario de la cuenta'
                       else 'Límite horario del club' end,
        detail = wait_minutes::text;
    end if;
  end;$new$;
  old_due constant text := 'bm_pinto.registration_due_190(submission_id,1)';
  -- La ficha con el año aún no existe. paymentDates es un array JSON que empieza en 0.
  new_due constant text := $due$bm_pinto.campaign_date_192(bm_pinto.campaign_year_191('registration',false),'paymentDates',0)$due$;
begin
  perform set_config('lock_timeout','3s',true);
  if position(new_limit in submit_sql)>0 and position(new_due in receipt_sql)>0
     and position(new_quota in member_sql)>0 and position(new_clock in member_sql)>0 then return; end if;
  if position(old_limit in submit_sql)=0 or position(old_due in receipt_sql)=0
     or position(old_clock in member_sql)=0 or position(old_quota in member_sql)=0
     or position('pg_advisory_xact_lock(27082027)' in submit_sql)=0
     or position('pg_advisory_xact_lock(27082027)' in submit_sql)>position(old_limit in submit_sql) then
    raise exception 'Revisa la versión de las funciones de inscripción antes de aplicar la 242';
  end if;
  create index if not exists registration_received_242 on bm_pinto.registration_tests(received_at);
  create index if not exists registration_owner_242 on bm_pinto.registration_test_owners(user_id,registration_id);
  execute replace(submit_sql,old_limit,new_limit);
  execute replace(receipt_sql,old_due,new_due);
  -- Hasta 200 consultas de golpe. Se recupera una por segundo sin reiniciar al cambiar de minuto.
  execute replace(replace(member_sql,old_clock,new_clock),old_quota,new_quota);
end;
$migration$;
