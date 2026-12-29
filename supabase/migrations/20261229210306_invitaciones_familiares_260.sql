-- Solo altas nuevas. Aceptar no concede acceso.
create table if not exists bm_pinto.family_invites_260 (
 id uuid primary key default gen_random_uuid(),
 family_id uuid not null references bm_pinto.families(id) on delete cascade,
 contact_id uuid not null references bm_pinto.family_contacts(id) on delete cascade,
 email text not null, created_by uuid not null,
 created_at timestamptz not null default now(), expires_at timestamptz not null default now()+interval '14 days',
 status text not null default 'waiting' check(status in ('waiting','review','declined','approved','rejected')),
 recipient uuid, answered_at timestamptz, reviewer uuid, reviewed_at timestamptz,
 mail_state text not null default 'queued' check(mail_state in ('queued','sending','sent','failed','uncertain')),
 claimed_at timestamptz, attempts int not null default 0,
 unique(family_id,email)
);
alter table bm_pinto.family_invites_260 enable row level security;
revoke all on bm_pinto.family_invites_260 from public,anon,authenticated;
create index if not exists invite_mail_260 on bm_pinto.family_invites_260(email,created_at);

do $$begin
 if to_regprocedure('bm_pinto.attach_before_invites_260(uuid,jsonb)') is null then
  alter function bm_pinto.attach_registration_family(uuid,jsonb) rename to attach_before_invites_260;
 end if;
end$$;
create or replace function bm_pinto.attach_registration_family(reg uuid,extra jsonb default '{}')
returns uuid language plpgsql set search_path='' as $$
declare f uuid:=bm_pinto.attach_before_invites_260(reg,extra);
 target text:=lower(btrim(extra#>>'{additional,email}')); actor uuid:=auth.uid();
begin
 if actor is null or target is null or target !~ '^[^[:space:]@,;<>"]+@[^[:space:]@,;<>"]+[.][^[:space:]@,;<>"]+$'
 or not exists(select 1 from bm_pinto.registration_test_owners where user_id=actor and registration_id=reg)
 or not exists(select 1 from bm_pinto.family_registration_players l join bm_pinto.family_players p on p.id=l.player_id
  where l.registration_id=reg and p.family_id=f and p.birth>(now() at time zone 'Europe/Madrid')::date-interval '18 years')
 or exists(select 1 from auth.users u join bm_pinto.family_accounts a on a.user_id=u.id where lower(btrim(u.email))=target and a.family_id=f)
 then return f; end if;
 insert into bm_pinto.family_invites_260(family_id,contact_id,email,created_by)
 select f,c.id,target,actor from bm_pinto.family_contacts c where c.family_id=f and lower(btrim(c.email))=target
 and c.full_name=left(extra#>>'{additional,name}',120) and c.relationship in ('father','mother','guardian') and c.account_id is null
 on conflict(family_id,email) do update set contact_id=excluded.contact_id,created_by=excluded.created_by,
 recipient=null,answered_at=null,reviewer=null,reviewed_at=null,created_at=now(),expires_at=excluded.expires_at,status='waiting',attempts=0,mail_state='queued',claimed_at=null
 where family_invites_260.status<>'approved' and family_invites_260.expires_at<=now();
 return f;
end$$;
revoke all on function bm_pinto.attach_registration_family(uuid,jsonb),bm_pinto.attach_before_invites_260(uuid,jsonb) from public,anon,authenticated;

create or replace function public.bm_pinto_invitations_260(management boolean default false)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=bm_pinto.verified_family_user(); mail text;
begin
 if management then perform bm_pinto.require_management_204(); end if;
 select lower(btrim(email)) into mail from auth.users where id=actor;
 return (select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'status',i.status,'created',i.created_at,'expires',i.expires_at)
 || case when management then jsonb_build_object('email',i.email,'name',c.full_name,'family',f.name,'mail',i.mail_state,'retry',i.attempts<3 and i.mail_state in ('failed','uncertain','sending') and i.claimed_at<now()-interval '10 minutes',
 'players',(select string_agg(p.full_name,', ' order by p.full_name) from bm_pinto.family_players p where p.family_id=f.id
 and p.birth>(now() at time zone 'Europe/Madrid')::date-interval '18 years')) else '{}'::jsonb end
 order by i.answered_at nulls last,i.created_at),'[]'::jsonb)
 from bm_pinto.family_invites_260 i join bm_pinto.families f on f.id=i.family_id
 join bm_pinto.family_contacts c on c.id=i.contact_id and c.family_id=f.id and lower(btrim(c.email))=i.email
 where c.account_id is null and i.expires_at>now() and
 ((management and (i.status='review' or (i.status='waiting' and (i.mail_state in ('failed','uncertain') or
 (i.mail_state='sending' and i.claimed_at<now()-interval '10 minutes') or (i.mail_state='queued' and i.created_at<now()-interval '30 minutes')))))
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
 if decision='retry' and i.status='waiting' and i.mail_state in ('failed','uncertain','sending') and i.claimed_at<now()-interval '10 minutes' and i.attempts<3 then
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

-- El acceso manual anterior sigue disponible para contactos históricos sin invitación.
create or replace function bm_pinto.guard_invite_260() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select from bm_pinto.family_invites_260 i join auth.users u on lower(btrim(u.email))=i.email
 where u.id=new.user_id and i.family_id=new.family_id and (i.status<>'approved' or i.recipient is distinct from new.user_id))
 then raise exception 'Revisa la invitación en Gestión del club';end if;
 return new;
end$$;
drop trigger if exists guard_invite_260 on bm_pinto.family_accounts;
create trigger guard_invite_260 before insert or update on bm_pinto.family_accounts for each row execute function bm_pinto.guard_invite_260();

create or replace function public.bm_pinto_invite_mail_260(job uuid default null,outcome text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if job is not null then
  update bm_pinto.family_invites_260 set mail_state=outcome where id=job and mail_state='sending' and outcome in ('sent','failed','uncertain');
  return to_jsonb(found);
 end if;
 if not pg_try_advisory_xact_lock(260260) then return null; end if;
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
