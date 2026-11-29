-- Preparado para revisión. NO ejecutar en producción durante la fase de bocetos.
begin;
create table if not exists bm_pinto.app_activity(id uuid primary key default gen_random_uuid(),target_id uuid not null,target_kind text not null,action text not null,actor_id uuid,created_at timestamptz not null default now());
create table if not exists bm_pinto.identity_reviews(case_key text primary key,decision text not null check(decision in('distinct','review','resolved')),note text not null default '',actor_id uuid not null,updated_at timestamptz not null default now());
alter table bm_pinto.app_activity enable row level security;alter table bm_pinto.identity_reviews enable row level security;
revoke all on bm_pinto.app_activity,bm_pinto.identity_reviews from public,anon,authenticated;
create or replace function bm_pinto.record_app_activity() returns trigger language plpgsql security definer set search_path='' as $$
declare n jsonb:=to_jsonb(new);o jsonb;event_name text;begin
 if tg_op='UPDATE' then o:=to_jsonb(old);else o:='{}';end if;
 if tg_table_name='membership_test_requests' then
 event_name:=case when n->>'rejected_at' is distinct from o->>'rejected_at' and n->>'rejected_at' is not null then 'Solicitud de socio rechazada' when n->>'approved_at' is distinct from o->>'approved_at' and n->>'approved_at' is not null then 'Solicitud de socio validada' when n->>'card_state' is distinct from o->>'card_state' then 'Estado de envío del carné actualizado' when tg_op='INSERT' then 'Solicitud de socio recibida' end;
 elsif tg_table_name='registration_tests' then event_name:='Inscripción recibida';
 elsif tg_table_name='membership_test_child_discounts' then event_name:='Descuento de socio aplicado';
 else event_name:=case when n->>'confirmed_at' is distinct from o->>'confirmed_at' and n->>'confirmed_at' is not null then 'Pago confirmado' when n->>'receipt_received_at' is distinct from o->>'receipt_received_at' and n->>'receipt_received_at' is not null then 'Justificante recibido' else null end;end if;
 if event_name is not null then insert into bm_pinto.app_activity(target_id,target_kind,action,actor_id) values(coalesce((n->>'registration_id')::uuid,(n->>'request_id')::uuid,(n->>'id')::uuid),case when tg_table_name='registration_tests' or n->>'registration_id' is not null then 'registration' else 'membership' end,event_name,auth.uid());end if;return new;
end;$$;
do $$begin
execute 'drop trigger if exists app_activity_167 on bm_pinto.registration_tests';execute 'create trigger app_activity_167 after insert on bm_pinto.registration_tests for each row execute function bm_pinto.record_app_activity()';
if to_regclass('bm_pinto.registration_test_payment_reviews') is not null then execute 'drop trigger if exists app_activity_167 on bm_pinto.registration_test_payment_reviews';execute 'create trigger app_activity_167 after insert or update on bm_pinto.registration_test_payment_reviews for each row execute function bm_pinto.record_app_activity()';end if;
if to_regclass('bm_pinto.membership_test_child_discounts') is not null then execute 'drop trigger if exists app_activity_167 on bm_pinto.membership_test_child_discounts';execute 'create trigger app_activity_167 after insert on bm_pinto.membership_test_child_discounts for each row execute function bm_pinto.record_app_activity()';end if;
end;$$;
drop trigger if exists app_activity_167 on bm_pinto.membership_test_requests;
create trigger app_activity_167 after insert or update on bm_pinto.membership_test_requests for each row execute function bm_pinto.record_app_activity();
revoke all on function bm_pinto.record_app_activity() from public,anon,authenticated;

create or replace function public.bm_pinto_player_activity(p_player_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare dossier jsonb;result jsonb;begin
 dossier:=public.bm_pinto_player_dossier(p_player_id); -- La misma autorización que la ficha, antes de consultar nada.
 select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'action',a.action,'at',a.created_at,'actor',case when public.bm_pinto_is_admin() then coalesce(nullif(u.raw_user_meta_data->>'full_name',''),'Administrador del club') else 'Club' end) order by a.created_at desc),'[]') into result
 from bm_pinto.app_activity a left join auth.users u on u.id=a.actor_id where (a.target_kind='registration' and exists(select 1 from bm_pinto.family_registration_players l where l.player_id=p_player_id and l.registration_id=a.target_id)) or (a.target_kind='membership' and exists(select 1 from jsonb_array_elements(dossier->'memberships') m where m->>'id'=a.target_id::text));
 return result||(select coalesce(jsonb_agg(jsonb_build_object('id','registration:'||t.id,'action','Inscripción recibida','at',t.received_at,'actor','Autor no registrado')),'[]') from bm_pinto.registration_tests t join bm_pinto.family_registration_players l on l.registration_id=t.id where l.player_id=p_player_id and not exists(select 1 from bm_pinto.app_activity a where a.target_id=t.id and a.target_kind='registration' and a.action='Inscripción recibida'));
end;$$;

create or replace function public.bm_pinto_player_renewal_context(p_player_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare dossier jsonb;year_value integer;source_year integer;target_year integer;exists_current boolean;begin
 dossier:=public.bm_pinto_player_dossier(p_player_id);
 if not exists(select 1 from bm_pinto.family_players p where p.id=p_player_id and (p.personal_account=auth.uid() or ((dossier->>'is_minor')::boolean and exists(select 1 from bm_pinto.family_accounts a where a.family_id=p.family_id and a.user_id=auth.uid())))) then raise exception 'La renovación debe tramitarla una cuenta autorizada de la familia o del propio jugador' using errcode='42501';end if;
 select start_year into strict year_value from bm_pinto.campaign_release_state where singleton;
 select max(left(h.season,4)::integer) into source_year from bm_pinto.family_history_players l join bm_pinto.registration_history h on h.source_row=l.source_row where l.player_id=p_player_id;
 target_year:=greatest(coalesce(source_year+1,year_value),year_value);
 select exists(select 1 from bm_pinto.family_registration_players l join bm_pinto.registration_test_details d on d.registration_id=l.registration_id where l.player_id=p_player_id and left(d.details->'privacy'->>'version',4)=target_year::text) into exists_current;
 return jsonb_build_object('dossier',dossier,'year',target_year,'season',target_year::text||'/'||(target_year+1)::text,'open',target_year=year_value,'already_registered',exists_current);
end;$$;
-- Impide dos inscripciones nuevas de una misma ficha en una temporada, también con envíos simultáneos.
create or replace function bm_pinto.guard_player_season_167() returns trigger language plpgsql security definer set search_path='' as $$
declare version_value text;active_year integer;begin
 select left(details->'privacy'->>'version',4) into version_value from bm_pinto.registration_test_details where registration_id=new.registration_id;
 if version_value~'^[0-9]{4}$' then
 select start_year into strict active_year from bm_pinto.campaign_release_state where singleton;
 if version_value<>active_year::text then raise exception 'La temporada de esta inscripción no está abierta' using errcode='23514';end if;
 perform pg_advisory_xact_lock(hashtextextended(new.player_id::text||':'||version_value,167));
 if exists(select 1 from bm_pinto.family_registration_players l join bm_pinto.registration_test_details d on d.registration_id=l.registration_id where l.player_id=new.player_id and l.registration_id<>new.registration_id and left(d.details->'privacy'->>'version',4)=version_value) then raise exception 'Este jugador ya tiene una inscripción en esta temporada' using errcode='23505';end if;end if;return new;
end;$$;
drop trigger if exists guard_player_season_167 on bm_pinto.family_registration_players;
create trigger guard_player_season_167 before insert on bm_pinto.family_registration_players for each row execute function bm_pinto.guard_player_season_167();
revoke all on function bm_pinto.guard_player_season_167() from public,anon,authenticated;

create or replace function public.bm_pinto_member_card_for_download(p_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=bm_pinto.verified_family_user();r bm_pinto.membership_test_requests;begin
 select * into strict r from bm_pinto.membership_test_requests where id=p_id;
 if not public.bm_pinto_is_admin() and lower(btrim(r.profile->>'email')) is distinct from (select lower(btrim(email)) from auth.users where id=actor) then raise exception 'Acceso reservado' using errcode='42501';end if;
 if r.approved_at is null or r.rejected_at is not null or r.awaiting_receipt or r.is_campaign is distinct from true then raise exception 'Carné no disponible' using errcode='42501';end if;
 return jsonb_build_object('name',r.profile->>'fullName','season',r.season,'valid_until',make_date(right(r.season,4)::integer,8,31));
end;$$;

create or replace function public.bm_pinto_identity_cases() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 perform bm_pinto.verified_family_user();if not public.bm_pinto_is_admin() then raise exception 'Solo el club' using errcode='42501';end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('key',q.key,'kind',q.kind,'name',q.name,'other_name',q.other_name,'player_id',q.player_id,'other_id',q.other_id,'note',q.note,'decision',r.decision,'review_note',r.note) order by q.name),'[]') from (
 select 'players:'||a.id||':'||b.id as key,'duplicate' as kind,a.full_name as name,b.full_name as other_name,a.id as player_id,b.id as other_id,'Mismo nombre y fecha de nacimiento en fichas distintas. Revisar antes de relacionar.' as note
 from bm_pinto.family_players a join bm_pinto.family_players b on a.id<b.id and a.birth=b.birth and bm_pinto.dorsal_name(a.full_name)=bm_pinto.dorsal_name(b.full_name)
 union all select 'contact:'||c.id,'contact',c.full_name,null,(select p.id from bm_pinto.family_players p where p.family_id=c.family_id order by p.full_name limit 1),null,'Relación familiar pendiente de confirmar.' from bm_pinto.family_contacts c where not c.confirmed
 ) q left join bm_pinto.identity_reviews r on r.case_key=q.key);
end;$$;
create or replace function public.bm_pinto_review_identity_case(p_key text,p_decision text,p_note text default '') returns void language plpgsql security definer set search_path='' as $$
declare actor uuid:=bm_pinto.verified_family_user();begin
 if not public.bm_pinto_is_admin() then raise exception 'Solo el club' using errcode='42501';end if;
 if p_decision not in('distinct','review','resolved') or length(p_note)>500 or not exists(select 1 from jsonb_array_elements(public.bm_pinto_identity_cases()) c where c->>'key'=p_key) then raise exception 'Revisión incorrecta';end if;
 insert into bm_pinto.identity_reviews values(p_key,p_decision,btrim(p_note),actor,now()) on conflict(case_key) do update set decision=excluded.decision,note=excluded.note,actor_id=excluded.actor_id,updated_at=excluded.updated_at;
end;$$;
revoke all on function public.bm_pinto_player_activity(uuid),public.bm_pinto_player_renewal_context(uuid),public.bm_pinto_member_card_for_download(uuid),public.bm_pinto_identity_cases(),public.bm_pinto_review_identity_case(text,text,text) from public,anon,authenticated;
grant execute on function public.bm_pinto_player_activity(uuid),public.bm_pinto_player_renewal_context(uuid),public.bm_pinto_member_card_for_download(uuid),public.bm_pinto_identity_cases(),public.bm_pinto_review_identity_case(text,text,text) to authenticated;
create table if not exists bm_pinto.user_notice_reads(user_id uuid not null references auth.users(id) on delete cascade,key text not null check(length(key) between 1 and 300),primary key(user_id,key));
alter table bm_pinto.user_notice_reads enable row level security;revoke all on bm_pinto.user_notice_reads from public,anon,authenticated;
create or replace function public.bm_pinto_notice_reads(p_key text default null,p_read boolean default true) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=bm_pinto.verified_family_user();begin
 if p_key is not null then if length(p_key) not between 1 and 300 then raise exception 'Aviso incorrecto';end if;if p_read then insert into bm_pinto.user_notice_reads values(actor,p_key) on conflict do nothing;else delete from bm_pinto.user_notice_reads where user_id=actor and key=p_key;end if;end if;
 return (select coalesce(jsonb_agg(key),'[]') from bm_pinto.user_notice_reads where user_id=actor);
end;$$;
revoke all on function public.bm_pinto_notice_reads(text,boolean) from public,anon,authenticated;grant execute on function public.bm_pinto_notice_reads(text,boolean) to authenticated;
notify pgrst,'reload schema';commit;
