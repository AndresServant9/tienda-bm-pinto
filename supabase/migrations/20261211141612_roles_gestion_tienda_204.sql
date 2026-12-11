-- Permisos complementarios de cuentas existentes. No asigna roles a ninguna persona.
begin;
create table if not exists bm_pinto.staff_accounts_204(
 user_id uuid primary key references auth.users(id) on delete cascade,
 management boolean not null default false,
 store boolean not null default false,
 version integer not null default 1 check(version>0),
 updated_by uuid references auth.users(id) on delete set null,
 updated_at timestamptz not null default now()
);
create table if not exists bm_pinto.staff_role_audit_204(
 id bigint generated always as identity primary key,
 user_id uuid references auth.users(id) on delete set null,
 actor_id uuid references auth.users(id) on delete set null,
 before_roles jsonb not null,
 after_roles jsonb not null,
 changed_at timestamptz not null default now()
);
alter table bm_pinto.staff_accounts_204 enable row level security;
alter table bm_pinto.staff_role_audit_204 enable row level security;
revoke all on bm_pinto.staff_accounts_204,bm_pinto.staff_role_audit_204 from public,anon,authenticated;
revoke all on sequence bm_pinto.staff_role_audit_204_id_seq from public,anon,authenticated;

create or replace function bm_pinto.permission_204(area text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null
  and lower(btrim(u.email))=lower(btrim(auth.jwt()->>'email')) and (
   exists(select 1 from bm_pinto.club_admins a where a.user_id=u.id)
   or exists(select 1 from bm_pinto.staff_accounts_204 s where s.user_id=u.id
    and case area when 'management' then s.management when 'store' then s.store else false end)))
$$;
revoke all on function bm_pinto.permission_204(text) from public,anon,authenticated,service_role;
create or replace function public.bm_pinto_can_manage_club_204() returns boolean
language sql stable security definer set search_path='' as $$select bm_pinto.permission_204('management')$$;
create or replace function public.bm_pinto_can_manage_store_204() returns boolean
language sql stable security definer set search_path='' as $$select bm_pinto.permission_204('store')$$;
revoke all on function public.bm_pinto_can_manage_club_204(),public.bm_pinto_can_manage_store_204() from public,anon,authenticated;
grant execute on function public.bm_pinto_can_manage_club_204(),public.bm_pinto_can_manage_store_204() to authenticated;

create or replace function bm_pinto.require_management_204() returns void
language plpgsql stable security definer set search_path='' as $$begin
 if not bm_pinto.permission_204('management') then raise exception 'Acceso reservado a gestión del club.' using errcode='42501';end if;
end;$$;
create or replace function bm_pinto.require_store_204() returns void
language plpgsql stable security definer set search_path='' as $$begin
 if not bm_pinto.permission_204('store') then raise exception 'Acceso reservado a gestión de pedidos.' using errcode='42501';end if;
end;$$;
create or replace function bm_pinto.require_activity_staff_204() returns uuid
language plpgsql stable security definer set search_path='' as $$declare actor uuid:=bm_pinto.verified_family_user();begin
 if not bm_pinto.activity_staff_200() then raise exception 'Acceso reservado al equipo del club.' using errcode='42501';end if;return actor;
end;$$;
revoke all on function bm_pinto.require_management_204(),bm_pinto.require_store_204(),bm_pinto.require_activity_staff_204() from public,anon,authenticated,service_role;

create or replace function public.bm_pinto_my_club_roles() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=bm_pinto.verified_family_user();a boolean:=bm_pinto.permission_204('roles');s bm_pinto.staff_accounts_204;begin
 if not exists(select 1 from auth.users where id=actor and lower(btrim(email))=lower(btrim(auth.jwt()->>'email'))) then raise exception 'Vuelve a iniciar sesión.' using errcode='42501';end if;
 select * into s from bm_pinto.staff_accounts_204 where user_id=actor;
 return jsonb_build_object('admin',a,'coach',exists(select 1 from bm_pinto.coach_accounts where user_id=actor and active),
 'management',coalesce(s.management,false),'store',coalesce(s.store,false),
 'manage_club',a or coalesce(s.management,false),'manage_store',a or coalesce(s.store,false),'manage_roles',a);
end;$$;

create or replace function public.bm_pinto_admin_role_accounts_204(p_query text default '',p_filter text default 'staff',p_offset integer default 0,p_limit integer default 20) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare query_value text:=lower(btrim(coalesce(p_query,'')));begin
 if not bm_pinto.permission_204('roles') then raise exception 'Solo un administrador puede gestionar roles.' using errcode='42501';end if;
 if p_filter is null or p_filter not in('all','staff','coaches','management','store') or p_offset is null or p_offset<0 or p_limit is null or p_limit not between 1 and 50 or length(query_value)>120 then raise exception 'Revisa los filtros.' using errcode='PT422';end if;
 if p_filter='all' and length(query_value)<2 then raise exception 'Escribe al menos dos caracteres del nombre o correo.' using errcode='PT422';end if;
 return (with accounts as (
  select u.id user_id,coalesce(nullif(btrim(u.raw_user_meta_data->>'full_name'),''),nullif(btrim(u.raw_user_meta_data->>'store_name'),''),u.email) name,u.email,u.email_confirmed_at is not null verified,
  exists(select 1 from bm_pinto.club_admins a where a.user_id=u.id) admin,
  coalesce(c.active,false) coach,coalesce(s.management,false) management,coalesce(s.store,false) store,
  jsonb_build_object('coach',coalesce(c.version,0),'staff',coalesce(s.version,0)) revision
  from auth.users u left join bm_pinto.coach_accounts c on c.user_id=u.id left join bm_pinto.staff_accounts_204 s on s.user_id=u.id where u.email is not null
 ),filtered as(select * from accounts where (case p_filter when 'all' then true when 'staff' then admin or coach or management or store when 'coaches' then coach when 'management' then management when 'store' then store end)
  and (query_value='' or strpos(lower(name),query_value)>0 or strpos(lower(email),query_value)>0)),
 page as(select * from filtered order by lower(name),user_id limit p_limit offset p_offset)
 select jsonb_build_object('total',(select count(*) from filtered),'rows',coalesce((select jsonb_agg(to_jsonb(p) order by lower(p.name),p.user_id) from page p),'[]')));
end;$$;

create or replace function public.bm_pinto_admin_set_roles_204(p_user_id uuid,p_roles text[],p_expected jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=bm_pinto.verified_family_user();u auth.users;c bm_pinto.coach_accounts;s bm_pinto.staff_accounts_204;before_roles jsonb;after_roles jsonb;revision jsonb;
 coach_value boolean:=coalesce('coach'=any(p_roles),false);management_value boolean:=coalesce('management'=any(p_roles),false);store_value boolean:=coalesce('store'=any(p_roles),false);
begin
 if not bm_pinto.permission_204('roles') then raise exception 'Solo un administrador puede gestionar roles.' using errcode='42501';end if;
 if p_user_id is null or p_roles is null or cardinality(p_roles)>3 or not p_roles<@array['coach','management','store']::text[] or array_position(p_roles,null) is not null or p_expected is null or jsonb_typeof(p_expected)<>'object' then raise exception 'Revisa los roles seleccionados.' using errcode='PT422';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user_id::text,178));
 select * into strict u from auth.users where id=p_user_id for update;
 select * into c from bm_pinto.coach_accounts where user_id=p_user_id for update;
 select * into s from bm_pinto.staff_accounts_204 where user_id=p_user_id for update;
 revision:=jsonb_build_object('coach',coalesce(c.version,0),'staff',coalesce(s.version,0));
 if p_expected is distinct from revision then raise exception 'Los roles han cambiado. Actualiza la búsqueda antes de guardar.' using errcode='40001';end if;
 if u.email_confirmed_at is null and ((coach_value and not coalesce(c.active,false)) or (management_value and not coalesce(s.management,false)) or (store_value and not coalesce(s.store,false))) then raise exception 'La cuenta debe verificar su correo antes de recibir un rol.' using errcode='PT422';end if;
 before_roles:=jsonb_build_object('coach',coalesce(c.active,false),'management',coalesce(s.management,false),'store',coalesce(s.store,false));
 after_roles:=jsonb_build_object('coach',coach_value,'management',management_value,'store',store_value);
 if before_roles<>after_roles then
  if coach_value<>coalesce(c.active,false) then perform public.bm_pinto_admin_set_coach(p_user_id,coach_value,coalesce(c.version,0));end if;
  if management_value<>coalesce(s.management,false) or store_value<>coalesce(s.store,false) then
   insert into bm_pinto.staff_accounts_204(user_id,management,store,updated_by) values(p_user_id,management_value,store_value,actor)
   on conflict(user_id) do update set management=excluded.management,store=excluded.store,version=bm_pinto.staff_accounts_204.version+1,updated_by=actor,updated_at=now();
  end if;
  insert into bm_pinto.staff_role_audit_204(user_id,actor_id,before_roles,after_roles) values(p_user_id,actor,before_roles,after_roles);
 end if;
 select * into c from bm_pinto.coach_accounts where user_id=p_user_id;
 select * into s from bm_pinto.staff_accounts_204 where user_id=p_user_id;
 return jsonb_build_object('user_id',p_user_id,'roles',after_roles,'revision',jsonb_build_object('coach',coalesce(c.version,0),'staff',coalesce(s.version,0)));
end;$$;
revoke all on function public.bm_pinto_my_club_roles(),public.bm_pinto_admin_role_accounts_204(text,text,integer,integer),public.bm_pinto_admin_set_roles_204(uuid,text[],jsonb) from public,anon,authenticated;
grant execute on function public.bm_pinto_my_club_roles(),public.bm_pinto_admin_role_accounts_204(text,text,integer,integer),public.bm_pinto_admin_set_roles_204(uuid,text[],jsonb) to authenticated;

-- Lista explícita de operaciones del club. No se convierte Gestión en Administrador.
do $$declare r record;definition text;begin
 for r in select p.oid from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in('public','bm_pinto') and p.proname=any(array[
 'require_panel_admin_189','activity_staff_200','activity_receipt_access_200',
 'bm_pinto_activate_registration_test_agreement','bm_pinto_activities_home_200','bm_pinto_activity_bill_200','bm_pinto_activity_command_200','bm_pinto_activity_notices_200','bm_pinto_activity_receipt_200',
 'bm_pinto_configure_registration_test_agreement','bm_pinto_confirm_family_contact','bm_pinto_confirm_player_purchases','bm_pinto_confirm_registration_test_payment','bm_pinto_delete_registration_test','bm_pinto_deliver_membership_card','bm_pinto_download_registration_test_receipt','bm_pinto_edit_registration_test_payments','bm_pinto_family_players',
 'bm_pinto_grant_lifetime_membership','bm_pinto_identity_cases','bm_pinto_import_renewal_directory','bm_pinto_latest_registration_reminders','bm_pinto_latest_registration_test_reminder','bm_pinto_link_family_account','bm_pinto_link_player_account','bm_pinto_list_registration_tests','bm_pinto_member_card_for_download','bm_pinto_membership_card_context_193','bm_pinto_membership_card_routes','bm_pinto_membership_test_card','bm_pinto_membership_test_card_name','bm_pinto_membership_test_card_recipient',
 'bm_pinto_open_player_source','bm_pinto_player_activity','bm_pinto_player_dossier','bm_pinto_player_matches_185','bm_pinto_preview_registration_reminders','bm_pinto_preview_registration_test_reminders','bm_pinto_read_registration_test_details','bm_pinto_registration_dorsals','bm_pinto_registration_test_membership_redemption','bm_pinto_registration_test_payment_states','bm_pinto_registration_test_payments','bm_pinto_reject_registration_test_receipt','bm_pinto_review_identity_case','bm_pinto_review_membership_test','bm_pinto_revoke_family_contact','bm_pinto_revoke_player_purchases','bm_pinto_set_player_photo','bm_pinto_admin_registration_history','bm_pinto_find_membership_requests'
 ]) loop
  select pg_get_functiondef(r.oid) into definition;
  definition:=replace(replace(definition,'public.bm_pinto_is_admin()','public.bm_pinto_can_manage_club_204()'),'bm_pinto.require_admin()','bm_pinto.require_management_204()');
  if (select proname from pg_proc where oid=r.oid)='bm_pinto_player_dossier' and position('orders_allowed boolean' in definition)=0 then
   definition:=replace(definition,'member_state jsonb;','member_state jsonb;orders_allowed boolean;');
   -- Las compras propias siguen disponibles; Gestión no recibe pedidos ajenos.
   definition:=replace(definition,$old$if to_regclass('bm_pinto.orders') is not null then$old$, $new$orders_allowed:=public.bm_pinto_can_manage_store_204() or p.personal_account is not distinct from actor or (minor and exists(select 1 from bm_pinto.family_accounts where family_id=p.family_id and user_id=actor)); if to_regclass('bm_pinto.orders') is not null and orders_allowed then$new$);
   definition:=replace(definition,$old$'orders',orders_value,$old$,$new$'orders',orders_value,'orders_allowed',orders_allowed,$new$);
  end if;
  if (select proname from pg_proc where oid=r.oid) in('bm_pinto_confirm_family_contact','bm_pinto_confirm_player_purchases') then
   definition:=replace(definition,$old$'orders',(select count(*) from bm_pinto.orders where lower(btrim(email))=email_value and not is_test)$old$,$new$'orders',case when public.bm_pinto_can_manage_store_204() then (select count(*) from bm_pinto.orders where lower(btrim(email))=email_value and not is_test) else null end$new$);
  end if;
  -- No reinsertar variables o envoltorios al volver a aplicar la migración.
  if definition is distinct from pg_get_functiondef(r.oid) then execute definition;end if;
 end loop;
end;$$;

-- Compras: exclusivamente Administrador o Tienda. require_admin conserva su significado.
do $$declare r record;definition text;begin
 for r in select p.oid from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname=any(array['bm_pinto_check_test_member','bm_pinto_close_test_batch','bm_pinto_confirm_test_payment','bm_pinto_create_test_order','bm_pinto_new_guest_test_link','bm_pinto_register_test_receipt','bm_pinto_test_panel']) loop
  select pg_get_functiondef(r.oid) into definition;definition:=replace(definition,'bm_pinto.require_admin()','bm_pinto.require_store_204()');execute definition;
 end loop;
 for r in select p.oid from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname=any(array['bm_pinto_activity_directory_200','bm_pinto_activity_distribution_preview_201','bm_pinto_activity_distribution_apply_201']) loop
  select pg_get_functiondef(r.oid) into definition;definition:=replace(definition,'bm_pinto.require_coach_179()','bm_pinto.require_activity_staff_204()');execute definition;
 end loop;
end;$$;
alter policy bm_pinto_test_files_read on storage.objects using(bucket_id=any(array['bm-pinto-justificantes','bm-pinto-lotes']) and public.bm_pinto_can_manage_store_204());
alter policy bm_pinto_test_receipts_insert on storage.objects with check(bucket_id='bm-pinto-justificantes' and public.bm_pinto_can_manage_store_204());
alter policy bm_pinto_test_batches_insert on storage.objects with check(bucket_id='bm-pinto-lotes' and public.bm_pinto_can_manage_store_204());
notify pgrst,'reload schema';
commit;
