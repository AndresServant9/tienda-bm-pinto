-- pg_net despacha la petición después de confirmar la transacción.
-- No se despierta al aceptar, autorizar ni registrar el resultado del correo.
alter table bm_pinto.family_invites_260 add column if not exists queued_at timestamptz not null default now();

create or replace function bm_pinto.dispatch_invite_261()
returns trigger language plpgsql security definer set search_path='' as $$
declare stamp text; signature text;
begin
 if new.status<>'waiting' or new.mail_state<>'queued' or new.expires_at<=now() then return new; end if;
 if tg_op='UPDATE' and old.mail_state='queued' and new.expires_at=old.expires_at
    and old.queued_at>=now()-interval '30 minutes' then return new; end if;
 update bm_pinto.family_invites_260 set queued_at=clock_timestamp() where id=new.id;
 begin
  stamp:=floor(extract(epoch from clock_timestamp()))::bigint::text;
  select encode(extensions.hmac('invitacion-familiar:'||stamp,decrypted_secret,'sha256'),'hex')
  into strict signature from vault.decrypted_secrets
  where name='registration_reminder_cron_secret' and length(decrypted_secret)>=32;
  perform net.http_post(
    url:='https://dfwnzfznhnkcqrdcydnx.supabase.co/functions/v1/invitacion-familiar',
    headers:=jsonb_build_object('Content-Type','application/json','x-family-time',stamp,'x-family-cron',signature),
    body:='{}'::jsonb,timeout_milliseconds:=60000);
 exception when others then
  -- Una incidencia al encolar el correo no debe invalidar la inscripción.
  update bm_pinto.family_invites_260 set mail_state='failed',claimed_at=now(),attempts=attempts+1 where id=new.id;
 end;
 return new;
end$$;
revoke all on function bm_pinto.dispatch_invite_261() from public,anon,authenticated;
drop trigger if exists dispatch_invite_261 on bm_pinto.family_invites_260;
create trigger dispatch_invite_261 after insert or update of mail_state on bm_pinto.family_invites_260
 for each row when (new.mail_state='queued') execute function bm_pinto.dispatch_invite_261();

create or replace function public.bm_pinto_invitations_260(management boolean default false)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=bm_pinto.verified_family_user(); mail text;
begin
 if management then perform bm_pinto.require_management_204(); end if;
 select lower(btrim(email)) into mail from auth.users where id=actor;
 return (select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'status',i.status,'created',i.created_at,'expires',i.expires_at)
 || case when management then jsonb_build_object('email',i.email,'name',c.full_name,'family',f.name,'mail',i.mail_state,'retry',i.attempts<3 and ((i.mail_state in ('failed','uncertain','sending') and i.claimed_at<now()-interval '10 minutes') or (i.mail_state='queued' and i.queued_at<now()-interval '30 minutes')),
 'players',(select string_agg(p.full_name,', ' order by p.full_name) from bm_pinto.family_players p where p.family_id=f.id
 and p.birth>(now() at time zone 'Europe/Madrid')::date-interval '18 years')) else '{}'::jsonb end
 order by i.answered_at nulls last,i.created_at),'[]'::jsonb)
 from bm_pinto.family_invites_260 i join bm_pinto.families f on f.id=i.family_id
 join bm_pinto.family_contacts c on c.id=i.contact_id and c.family_id=f.id and lower(btrim(c.email))=i.email
 where c.account_id is null and i.expires_at>now() and
 ((management and (i.status='review' or (i.status='waiting' and (i.mail_state in ('failed','uncertain') or
 (i.mail_state='sending' and i.claimed_at<now()-interval '10 minutes') or (i.mail_state='queued' and i.queued_at<now()-interval '30 minutes')))))
 or (not management and mail=i.email and (i.status='waiting' or (i.status='review' and i.recipient=actor)))));
end$$;

create or replace function public.bm_pinto_answer_invitation_260(invitation uuid,decision text)
returns void language plpgsql security definer set search_path='' as $$
declare actor uuid:=bm_pinto.verified_family_user(); i bm_pinto.family_invites_260; mail text;
begin
 select * into i from bm_pinto.family_invites_260 where id=invitation and expires_at>now() for update;
 if not found then raise exception 'Invitación no disponible'; end if;
 perform 1 from bm_pinto.family_contacts where id=i.contact_id and family_id=i.family_id
 and account_id is null and lower(btrim(email))=i.email and relationship in ('mother','father','guardian') for update;
 if not found then raise exception 'Revisa el contacto';end if;
 if decision in ('accept','decline') then
  select lower(btrim(email)) into mail from auth.users where id=actor;
  if i.status<>'waiting' or mail is distinct from i.email or actor=i.created_by then raise exception 'Acceso denegado' using errcode='42501';end if;
  update bm_pinto.family_invites_260 set recipient=actor,answered_at=now(),
    status=case when decision='accept' then 'review' else 'declined' end,
    expires_at=now()+interval '30 days' where id=i.id;
  return;
 end if;
 perform bm_pinto.require_management_204();
 if decision='retry' and i.status='waiting' and ((i.mail_state in ('failed','uncertain','sending') and i.claimed_at<now()-interval '10 minutes') or (i.mail_state='queued' and i.queued_at<now()-interval '30 minutes')) and i.attempts<3 then
  update bm_pinto.family_invites_260 set mail_state='queued',claimed_at=null where id=i.id;
  return;
 end if;
 if i.status<>'review' or decision is null or decision not in ('approve','reject') or actor=i.recipient then raise exception 'Revisión no disponible';end if;
 if decision='approve' then
  perform 1 from auth.users where id=i.recipient and lower(btrim(email))=i.email and email_confirmed_at is not null for update;
  if not found or not exists(select from bm_pinto.family_players p where p.family_id=i.family_id and p.birth>(now() at time zone 'Europe/Madrid')::date-interval '18 years')
  then raise exception 'Revisa la familia y la cuenta';end if;
 end if;
 update bm_pinto.family_invites_260 set reviewer=actor,reviewed_at=now(),
 status=case when decision='approve' then 'approved' else 'rejected' end where id=i.id;
 if decision='approve' then perform public.bm_pinto_link_family_account(i.family_id,i.email); end if;
end$$;
revoke all on function public.bm_pinto_invitations_260(boolean),public.bm_pinto_answer_invitation_260(uuid,text) from public,anon,authenticated;
grant execute on function public.bm_pinto_invitations_260(boolean),public.bm_pinto_answer_invitation_260(uuid,text) to authenticated;


create or replace function public.bm_pinto_invite_mail_260(job uuid default null,outcome text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if job is not null then
  update bm_pinto.family_invites_260 set mail_state=outcome where id=job and mail_state='sending' and outcome in ('sent','failed','uncertain');
  return to_jsonb(found);
 end if;
 perform pg_advisory_xact_lock(260260);
 with next_job as (
 select i.id from bm_pinto.family_invites_260 i join bm_pinto.family_contacts c on c.id=i.contact_id and c.family_id=i.family_id
 where i.status='waiting' and i.expires_at>now() and i.mail_state='queued' and c.account_id is null and lower(btrim(c.email))=i.email
 and not exists(select from bm_pinto.family_invites_260 j where j.email=i.email and j.claimed_at>now()-interval '1 day')
 and (select count(*) from bm_pinto.family_invites_260 j where j.created_by=i.created_by and j.claimed_at>now()-interval '1 day')<4
 order by i.created_at limit 1 for update of i skip locked)
 update bm_pinto.family_invites_260 i set claimed_at=now(),mail_state='sending',attempts=attempts+1 from next_job n where i.id=n.id
 returning jsonb_build_object('id',i.id,'email',i.email) into result;
 return result;
end$$;
revoke all on function public.bm_pinto_invite_mail_260(uuid,text) from public,anon,authenticated;
grant execute on function public.bm_pinto_invite_mail_260(uuid,text) to service_role;

do $$begin
 if exists(select from cron.job where jobname='invitaciones-familiares-260') then
  perform cron.unschedule('invitaciones-familiares-260');
 end if;
end$$;
