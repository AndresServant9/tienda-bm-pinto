-- Rol complementario a la cuenta existente. No concede administración ni acceso a fichas.
begin;
create table if not exists bm_pinto.coach_accounts (
 user_id uuid primary key references auth.users(id) on delete cascade,
 active boolean not null default true,
 granted_by uuid references auth.users(id) on delete set null,
 granted_at timestamptz not null default now(),
 updated_by uuid references auth.users(id) on delete set null,
 updated_at timestamptz not null default now(),
 version integer not null default 1 check(version>0)
);
create table if not exists bm_pinto.coach_role_audit (
 id bigint generated always as identity primary key,
 user_id uuid references auth.users(id) on delete set null,
 actor_id uuid references auth.users(id) on delete set null,
 action text not null check(action in ('grant','revoke')),
 changed_at timestamptz not null default now()
);
alter table bm_pinto.coach_accounts enable row level security;
alter table bm_pinto.coach_role_audit enable row level security;
revoke all on bm_pinto.coach_accounts,bm_pinto.coach_role_audit from public,anon,authenticated;
revoke all on sequence bm_pinto.coach_role_audit_id_seq from public,anon,authenticated;

create or replace function bm_pinto.require_coach_admin_178() returns uuid
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
 if actor is null or not exists(select 1 from auth.users where id=actor and email_confirmed_at is not null)
    or public.bm_pinto_is_admin() is distinct from true then
   raise exception 'Solo un administrador puede gestionar entrenadores' using errcode='42501';
 end if;
 return actor;
end;$$;
revoke all on function bm_pinto.require_coach_admin_178() from public,anon,authenticated;

create or replace function public.bm_pinto_admin_coach_accounts(
 p_query text default '',p_filter text default 'coaches',p_offset integer default 0,p_limit integer default 20
) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare query_value text:=lower(btrim(coalesce(p_query,''))); result jsonb;
begin
 perform bm_pinto.require_coach_admin_178();
 if p_filter is null or p_filter not in ('all','coaches') or p_offset is null or p_offset<0
   or p_limit is null or p_limit<1 or p_limit>50 or length(query_value)>120 then
   raise exception 'Revisa los filtros';
 end if;
 if p_filter='all' and length(query_value)<2 then raise exception 'Escribe al menos dos caracteres del nombre o correo';end if;
 with accounts as (
   select u.id user_id,coalesce(nullif(btrim(u.raw_user_meta_data->>'full_name'),''),nullif(btrim(u.raw_user_meta_data->>'fullName'),''),u.email) name,
     u.email,u.email_confirmed_at is not null verified,coalesce(c.active,false) coach,coalesce(c.version,0) role_version
   from auth.users u left join bm_pinto.coach_accounts c on c.user_id=u.id
   where u.email is not null
 ), filtered as (
   select * from accounts where (p_filter='all' or coach) and
     (query_value='' or strpos(lower(coalesce(name,'')),query_value)>0 or strpos(lower(email),query_value)>0)
 ), page as (select * from filtered order by coach desc,lower(name),user_id limit p_limit offset p_offset)
 select jsonb_build_object('total',(select count(*) from filtered),'rows',coalesce((select jsonb_agg(to_jsonb(p) order by p.coach desc,lower(p.name),p.user_id) from page p),'[]'::jsonb)) into result;
 return result;
end;$$;

create or replace function public.bm_pinto_admin_set_coach(p_user_id uuid,p_enabled boolean,p_expected integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=bm_pinto.require_coach_admin_178();account auth.users;role_row bm_pinto.coach_accounts;
begin
 if p_user_id is null or p_enabled is null or p_expected is null or p_expected<0 then raise exception 'Revisa la cuenta seleccionada';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user_id::text,178));
 select * into account from auth.users where id=p_user_id for update;
 if not found or account.email is null then raise exception 'Esta cuenta ya no existe';end if;
 if p_enabled and account.email_confirmed_at is null then raise exception 'La cuenta debe verificar su correo antes de ser entrenador';end if;
 select * into role_row from bm_pinto.coach_accounts where user_id=p_user_id for update;
 if coalesce(role_row.version,0)<>p_expected then raise exception 'La cuenta ha cambiado. Actualiza la búsqueda antes de continuar' using errcode='40001';end if;
 if coalesce(role_row.active,false)=p_enabled then
   return jsonb_build_object('user_id',p_user_id,'coach',p_enabled,'role_version',coalesce(role_row.version,0));
 end if;
 insert into bm_pinto.coach_accounts(user_id,active,granted_by,updated_by)
 values(p_user_id,p_enabled,actor,actor)
 on conflict(user_id) do update set active=excluded.active,updated_by=actor,updated_at=now(),
   granted_by=case when p_enabled then actor else bm_pinto.coach_accounts.granted_by end,
   granted_at=case when p_enabled then now() else bm_pinto.coach_accounts.granted_at end,
   version=bm_pinto.coach_accounts.version+1 returning * into role_row;
 insert into bm_pinto.coach_role_audit(user_id,actor_id,action) values(p_user_id,actor,case when p_enabled then 'grant' else 'revoke' end);
 return jsonb_build_object('user_id',p_user_id,'coach',role_row.active,'role_version',role_row.version);
end;$$;

create or replace function public.bm_pinto_my_club_roles() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists(select 1 from auth.users where id=auth.uid() and email_confirmed_at is not null) then
   raise exception 'Inicia sesión con una cuenta verificada' using errcode='42501';
 end if;
 return jsonb_build_object('coach',exists(select 1 from bm_pinto.coach_accounts where user_id=auth.uid() and active));
end;$$;
revoke all on function public.bm_pinto_admin_coach_accounts(text,text,integer,integer),public.bm_pinto_admin_set_coach(uuid,boolean,integer),public.bm_pinto_my_club_roles() from public,anon,authenticated;
grant execute on function public.bm_pinto_admin_coach_accounts(text,text,integer,integer),public.bm_pinto_admin_set_coach(uuid,boolean,integer),public.bm_pinto_my_club_roles() to authenticated;
notify pgrst,'reload schema';
commit;

