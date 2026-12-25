-- Carnés por la campaña de la solicitud. No envía correos ni abre campañas.
begin;
create table if not exists bm_pinto.membership_card_templates_193(start_year integer primary key references bm_pinto.campaign_rules_190(start_year),object_name text not null check(object_name~'^[A-Za-z0-9_.-]+[.]pdf$'));
alter table bm_pinto.membership_card_templates_193 enable row level security;
revoke all on bm_pinto.membership_card_templates_193 from public,anon,authenticated;
insert into bm_pinto.membership_card_templates_193 values(2026,'plantilla-carne-socio-2026-oficial.pdf'),(2027,'plantilla-carne-socio-2027-oficial.pdf') on conflict do nothing;
create or replace function public.bm_pinto_membership_card_context_193(p_id uuid,p_test boolean default false) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r bm_pinto.membership_test_requests;profile jsonb;y integer;object_value text;begin
 perform bm_pinto.verified_family_user();if public.bm_pinto_is_admin() is distinct from true then raise exception 'Acceso reservado al club' using errcode='42501';end if;
 if p_id is null or p_test is null then raise exception 'Solicitud incorrecta' using errcode='22023';end if;
 select * into strict r from bm_pinto.membership_test_requests where id=p_id;
 if r.approved_at is null or r.rejected_at is not null or r.awaiting_receipt or r.is_campaign=p_test then raise exception 'No hay una solicitud validada para este tipo de envío' using errcode='23514';end if;
 y:=left(r.season,4)::integer;profile:=bm_pinto.request_profile_192(p_id);
 select object_name into strict object_value from bm_pinto.membership_card_templates_193 where start_year=y;
 if nullif(btrim(profile->>'fullName'),'') is null then raise exception 'Falta el nombre del socio';end if;
 return jsonb_build_object('season',r.season,'full_name',profile->>'fullName','valid_until',make_date(y+1,8,31),'template',object_value);
end;$$;
revoke all on function public.bm_pinto_membership_card_context_193(uuid,boolean) from public,anon,authenticated;
grant execute on function public.bm_pinto_membership_card_context_193(uuid,boolean) to authenticated;
update bm_pinto.campaign_windows_191 set membership_ready=true where start_year in(2026,2027);

create table if not exists bm_pinto.function_upgrades_193(signature text primary key,previous_definition text not null,upgraded_hash text);
alter table bm_pinto.function_upgrades_193 enable row level security;
revoke all on bm_pinto.function_upgrades_193 from public,anon,authenticated;
do $guard$declare sig text;expected text;definition text;seen text;begin
 for sig,expected in select * from(values ('bm_pinto.sync_lifetime_memberships()','ea61d7d3f86c47bac8659e2b6cef2d7e'),('public.bm_pinto_claim_lifetime_card()','754de2a332c3dbc9ba51029637590dc8'),('public.bm_pinto_registration_reminder_payload(uuid,uuid)','43a751ea49b55b72041ae720ce3ece3b')) entries(signature,hash) loop
 definition:=pg_get_functiondef(to_regprocedure(sig));
 select upgraded_hash into seen from bm_pinto.function_upgrades_193 where signature=sig;
 if definition is null or (md5(replace(definition,E'\r\n',E'\n'))<>expected and md5(replace(definition,E'\r\n',E'\n')) is distinct from seen) then raise exception 'Revisa la función % antes de publicar',sig;end if;
 insert into bm_pinto.function_upgrades_193(signature,previous_definition) values(sig,definition) on conflict do nothing;
 end loop;end;$guard$;
CREATE OR REPLACE FUNCTION bm_pinto.sync_lifetime_memberships()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare y integer; s text;
begin
 y:=bm_pinto.campaign_year_191('membership',false);
 s:=y::text||'/'||(y+1)::text;
 insert into bm_pinto.memberships(season,identifier_hash)
 select s,identifier_hash from bm_pinto.lifetime_memberships on conflict do nothing;
 insert into bm_pinto.membership_renewal_directory(season,identifier_hash,full_name,email,profile)
 select s,identifier_hash,full_name,email,jsonb_build_object('fullName',full_name,'email',email,'lifetime',true)
 from bm_pinto.lifetime_memberships
 on conflict(season,identifier_hash) do update set
  full_name=excluded.full_name,email=excluded.email,
  profile=bm_pinto.membership_renewal_directory.profile||excluded.profile;
 -- Una campaña futura habilitada para pruebas no provoca un envío anticipado.
 if bm_pinto.campaign_is_open_191('membership') and exists(select 1 from bm_pinto.membership_campaign_settings where season=s and accepting_real_requests) then
  insert into bm_pinto.lifetime_card_deliveries(lifetime_id,season,full_name,recipient)
  select id,s,full_name,email from bm_pinto.lifetime_memberships on conflict do nothing;
 end if;
end;$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_claim_lifetime_card()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare delivery bm_pinto.lifetime_card_deliveries%rowtype;
begin
 perform bm_pinto.sync_lifetime_memberships();
 -- Tras un bloqueo no se presupone que SMTP no llegó a enviar el correo.
 update bm_pinto.lifetime_card_deliveries set state='uncertain',last_error='Revisar envío interrumpido'
 where state='sending' and attempted_at<now()-interval '10 minutes';
 select d.* into delivery from bm_pinto.lifetime_card_deliveries d
 where d.season=bm_pinto.membership_season_191() and bm_pinto.campaign_is_open_191('membership') and (d.state='pending' or (d.state='failed' and d.attempts<3 and d.attempted_at<now()-interval '1 day'))
 order by d.created_at,d.id for update of d skip locked limit 1;
 if not found then return null;end if;
 update bm_pinto.lifetime_card_deliveries set state='sending',attempt_id=gen_random_uuid(),
 attempted_at=now(),attempts=attempts+1,last_error=null where id=delivery.id returning * into delivery;
 return jsonb_build_object('id',delivery.id,'attempt',delivery.attempt_id,'season',delivery.season,
 'full_name',delivery.full_name,'recipient',delivery.recipient);
end;$function$
;
CREATE OR REPLACE FUNCTION public.bm_pinto_registration_reminder_payload(p_id uuid, p_attempt uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare batch bm_pinto.registration_reminder_batches%rowtype; payments jsonb; email text;
begin
 if coalesce(auth.role(),'')<>'service_role' then raise exception 'Acceso reservado al servicio de correo' using errcode='42501'; end if;
 select * into batch from bm_pinto.registration_reminder_batches where id=p_id and attempt_id=p_attempt and status='sending' for update;
 if not found then return null; end if;
 if batch.reference_date<>(now() at time zone 'Europe/Madrid')::date then
   update bm_pinto.registration_reminder_batches set status='cancelled' where id=p_id;
   return null;
 end if;
 -- Revisión inmediatamente anterior al envío: no insistir si ya está pagado/en revisión.
 select min(c.recipient),jsonb_agg((to_jsonb(c)-'user_id'-'recipient')||jsonb_build_object('season',bm_pinto.campaign_label_191(bm_pinto.registration_year_190(c.registration_id))) order by c.registration_id,c.installment)
   into email,payments from bm_pinto.registration_reminder_candidates(batch.reference_date) c where c.user_id=batch.user_id;
 if payments is null then
   update bm_pinto.registration_reminder_batches set status='cancelled',items='[]'::jsonb where id=p_id;
   return null;
 end if;
 update bm_pinto.registration_reminder_batches set recipient=email,items=payments where id=p_id;
 return jsonb_build_object('recipient',email,'items',payments);
end;
$function$
;
revoke all on function bm_pinto.sync_lifetime_memberships() from public,anon,authenticated;
revoke all on function public.bm_pinto_claim_lifetime_card(),public.bm_pinto_registration_reminder_payload(uuid,uuid) from public,anon,authenticated;
grant execute on function public.bm_pinto_claim_lifetime_card(),public.bm_pinto_registration_reminder_payload(uuid,uuid) to service_role;
update bm_pinto.function_upgrades_193 set upgraded_hash=md5(replace(pg_get_functiondef(to_regprocedure(signature)),E'\r\n',E'\n'));
notify pgrst,'reload schema';
commit;
