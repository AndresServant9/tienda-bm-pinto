-- Activación manual posterior al despliegue. No ejecutar en pruebas.
-- Configurar el mismo secreto aleatorio en Vault (family_invite_cron_secret)
-- y en la función invitacion-familiar (FAMILY_INVITE_CRON_SECRET).
do $$begin
 if not exists(select 1 from vault.decrypted_secrets where name='family_invite_cron_secret' and length(decrypted_secret)>=32)
 then raise exception 'Falta configurar el secreto de invitaciones';end if;
 perform cron.schedule('invitaciones-familiares-260','*/5 * * * *',$job$
 select net.http_post(
 url:='https://dfwnzfznhnkcqrdcydnx.supabase.co/functions/v1/invitacion-familiar',
 headers:=jsonb_build_object('Content-Type','application/json','x-family-cron',
   (select decrypted_secret from vault.decrypted_secrets where name='family_invite_cron_secret')),
 body:='{}'::jsonb,timeout_milliseconds:=60000)
 where exists(select from bm_pinto.family_invites_260 where status='waiting' and mail_state='queued' and expires_at>now());
 $job$);
end$$;
