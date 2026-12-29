-- Activación manual posterior al despliegue. No ejecutar en pruebas.
-- Firma específica para esta tarea con el secreto del programador de recordatorios.
do $$begin
 if not exists(select 1 from vault.decrypted_secrets where name='registration_reminder_cron_secret' and length(decrypted_secret)>=32)
 then raise exception 'Falta configurar el secreto de invitaciones';end if;
 perform cron.schedule('invitaciones-familiares-260','*/5 * * * *',$job$
 with tick as (select floor(extract(epoch from now()))::bigint::text as stamp)
 select net.http_post(
 url:='https://dfwnzfznhnkcqrdcydnx.supabase.co/functions/v1/invitacion-familiar',
 headers:=jsonb_build_object('Content-Type','application/json','x-family-time',stamp,'x-family-cron',
   (select encode(extensions.hmac('invitacion-familiar:'||stamp,decrypted_secret,'sha256'),'hex') from vault.decrypted_secrets where name='registration_reminder_cron_secret')),
 body:='{}'::jsonb,timeout_milliseconds:=60000) from tick
 where exists(select from bm_pinto.family_invites_260 where status='waiting' and mail_state='queued' and expires_at>now());
 $job$);
end$$;
