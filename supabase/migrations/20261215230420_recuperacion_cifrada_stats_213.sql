create table bm_pinto.stats_backups_213 (
 owner_id uuid not null references auth.users(id) on delete cascade,
 device uuid not null, label text not null check(length(label) between 1 and 40),
 secret_id uuid not null unique, digest bytea not null, payload jsonb not null,
 updated_at timestamptz not null default now(), primary key(owner_id,device));
alter table bm_pinto.stats_backups_213 enable row level security;
revoke all on bm_pinto.stats_backups_213 from public,anon,authenticated;
create function bm_pinto.stats_forget_213() returns trigger language plpgsql security definer set search_path='' as $$
begin
 delete from vault.secrets where id=old.secret_id;
 return old;
end $$;
revoke all on function bm_pinto.stats_forget_213() from public,anon,authenticated;
create trigger stats_forget_213 after delete on bm_pinto.stats_backups_213 for each row execute function bm_pinto.stats_forget_213();

create function public.bm_pinto_backup_213(p_device uuid,p_label text,p_secret text,p_payload jsonb)
returns timestamptz language plpgsql security definer set search_path='' as $$
declare actor uuid:=bm_pinto.require_coach_179(); sid uuid; stamp timestamptz;
begin
 if p_device is null or p_secret is null or p_secret !~ '^[A-Za-z0-9+/]{43}=$'
 or jsonb_typeof(p_payload) is distinct from 'object' or p_payload->>'format' is distinct from 'BMPS1'
 or coalesce(length(p_payload->>'data'),0)<24 or coalesce(length(p_payload->>'iv'),0)<>16
 or octet_length(p_payload::text)>8388608 then raise exception 'Copia no válida';end if;
 perform pg_advisory_xact_lock(hashtextextended(actor::text,213));
 select secret_id into sid from bm_pinto.stats_backups_213 where owner_id=actor and device=p_device;
 if sid is null then
  if (select count(*) from bm_pinto.stats_backups_213 where owner_id=actor)>=20 then raise exception 'Límite de copias';end if;
  sid:=vault.create_secret(p_secret);
  insert into bm_pinto.stats_backups_213(owner_id,device,label,secret_id,digest,payload)
  values(actor,p_device,p_label,sid,extensions.digest(p_secret,'sha256'),p_payload) returning updated_at into stamp;
 else
  update bm_pinto.stats_backups_213 set label=p_label,payload=p_payload,updated_at=clock_timestamp()
  where owner_id=actor and device=p_device and digest=extensions.digest(p_secret,'sha256') returning updated_at into stamp;
  if not found then raise exception 'Clave de copia incorrecta';end if;
 end if;
 return stamp;
end $$;

create function public.bm_pinto_recover_213(p_device uuid default null,p_remove boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=bm_pinto.require_coach_179(); result jsonb;
begin
 if not exists(select from jsonb_array_elements(auth.jwt()->'amr') a where a->>'method'='password'
 and to_timestamp((a->>'timestamp')::double precision) between now()-interval '10 minutes' and now()+interval '30 seconds')
 then raise exception 'Inicia sesión de nuevo' using errcode='42501';end if;
 if p_device is null then
  return (select coalesce(jsonb_agg(jsonb_build_object('id',device,'label',label,'date',updated_at) order by updated_at desc),'[]')
  from bm_pinto.stats_backups_213 where owner_id=actor);
 end if;
 if p_remove then
  delete from bm_pinto.stats_backups_213 where owner_id=actor and device=p_device;
  return to_jsonb(found);
 end if;
 select jsonb_build_object('secret',s.decrypted_secret,'payload',b.payload,'date',b.updated_at) into result
 from bm_pinto.stats_backups_213 b join vault.decrypted_secrets s on s.id=b.secret_id
 where b.owner_id=actor and b.device=p_device;
 if not found then raise exception 'Copia no disponible';end if;
 return result;
end $$;
revoke all on function public.bm_pinto_backup_213(uuid,text,text,jsonb),public.bm_pinto_recover_213(uuid,boolean) from public,anon,authenticated;
grant execute on function public.bm_pinto_backup_213(uuid,text,text,jsonb),public.bm_pinto_recover_213(uuid,boolean) to authenticated;
notify pgrst,'reload schema';
