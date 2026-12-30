-- Identidad para descuentos y renovaciones. Solo se consulta el correo vigente.
create function bm_pinto.account_email_266() returns text
language plpgsql stable security definer set search_path='' as $$
declare mail text;
begin
 select lower(btrim(u.email)) into mail from auth.users u
 where u.id=auth.uid() and u.email_confirmed_at is not null
   and lower(btrim(u.email))=lower(btrim(auth.jwt()->>'email'));
 if nullif(mail,'') is null then
   raise exception 'Inicia sesión con el correo vinculado al socio.' using errcode='42501';
 end if;
 return mail;
end $$;

create function bm_pinto.linked_266(doc text, season_label text, family boolean default false)
returns boolean language plpgsql stable security definer set search_path='' as $$
declare mail text:=bm_pinto.account_email_266(); k text:=bm_pinto.key_253(doc);
begin
 return exists(
   select from bm_pinto.membership_people_164 m
   where m.identifier_hash=k and m.season=season_label
   and (lower(btrim(m.email))=mail or (family and exists(
     select from bm_pinto.family_accounts a
     join bm_pinto.family_contacts c on c.family_id=a.family_id
     join bm_pinto.family_accounts other on other.family_id=a.family_id and other.user_id=c.account_id
     join auth.users u on u.id=other.user_id and u.email_confirmed_at is not null
     where a.user_id=auth.uid() and c.confirmed and c.identifier_hash=k
       and lower(btrim(c.email))=lower(btrim(m.email)) and lower(btrim(u.email))=lower(btrim(m.email))
   )))
 );
end $$;

create function bm_pinto.shop_linked_266(doc text) returns boolean
language sql stable security definer set search_path='' as $$
 select bm_pinto.linked_266(doc,bm_pinto.campaign_label_191(
   (select start_year from bm_pinto.campaign_release_state where singleton)))
$$;

create function bm_pinto.can_renew_266(doc text) returns boolean
language sql stable security definer set search_path='' as $$
 select coalesce(bm_pinto.account_email_266()=lower(btrim(bm_pinto.renewal_profile_for_192(
   bm_pinto.key_253(doc),bm_pinto.campaign_year_191('membership',false))->>'email')),false)
$$;

revoke all on function bm_pinto.account_email_266(),bm_pinto.linked_266(text,text,boolean),
 bm_pinto.shop_linked_266(text),bm_pinto.can_renew_266(text) from public,anon,authenticated,service_role;

-- Una misma regla al revisar y al guardar la inscripción. Solo relaciones familiares verificadas.
create or replace function bm_pinto.allowance_253(a text,b text,y int) returns int
language plpgsql stable set search_path='' as $$
declare s text:=bm_pinto.campaign_label_191(y);k text;l text;
begin
 if bm_pinto.linked_266(a,s,true) then k:=bm_pinto.key_253(a);end if;
 if bm_pinto.linked_266(b,s,true) then l:=bm_pinto.key_253(b);end if;
 if not bm_pinto.active_253(k,s) then k:=null;end if;
 if not bm_pinto.active_253(l,s) then l:=null;end if;
 if k is not null and l is not null and k<>l then return 12;end if;
 if coalesce(k,l) is null then return 0;end if;
 if bm_pinto.used_253(coalesce(k,l),s) then return -1;end if;
 return 1;
end $$;

-- Conservar los límites, la reserva, los justificantes y las comprobaciones anteriores.
-- Abortar si la definición de origen ha cambiado, en vez de dejar una vía sin proteger.
do $migration$
declare patch record; src text;
begin
 for patch in select * from (values
 ('public.bm_pinto_check_public_member(text)',
  'return bm_pinto.member_matches_for_192(normalized,',
  $p$return bm_pinto.linked_266(normalized,bm_pinto.campaign_label_191(bm_pinto.campaign_year_191('registration',false)))
         and bm_pinto.member_matches_for_192(normalized,$p$),
 ('bm_pinto.submit_registration_without_dorsals_140(uuid,jsonb,text,jsonb)',
  'valid_member:=bm_pinto.member_matches_for_192(detail',
  $p$valid_member:=bm_pinto.linked_266(detail->>'playerId',bm_pinto.campaign_label_191(bm_pinto.campaign_year_191('registration',false)))
          and bm_pinto.member_matches_for_192(detail$p$),
 ('public.bm_pinto_guest_test_member(text,text)',
  'and bm_pinto.member_matches(normalized);',
  'and bm_pinto.shop_linked_266(normalized) and bm_pinto.member_matches(normalized);'),
 ('public.bm_pinto_create_guest_test_order(text,jsonb)',
  'if link.result is not null then return link.result; end if;',
  $p$if nullif(btrim(payload->>'member_dni'),'') is not null then
    if not bm_pinto.shop_linked_266(payload->>'member_dni') then
      raise exception 'No se ha podido validar el descuento con esta cuenta.' using errcode='42501';
    end if;
  end if;
  if link.result is not null then return link.result; end if;$p$),
 ('public.bm_pinto_check_membership_renewal_192(text)',
  'if not public.bm_pinto_check_membership_test_renewal(p_identifier) then',
  $p$if not bm_pinto.can_renew_266(p_identifier) then return jsonb_build_object('eligible',false,'needs_birth',false);end if;
  if not public.bm_pinto_check_membership_test_renewal(p_identifier) then$p$),
 ('public.bm_pinto_submit_membership_request(uuid,text,text,jsonb,text,jsonb)',
  'reference:=public.bm_pinto_submit_membership_test(',
  $p$if p_kind='renew' then
    if not bm_pinto.can_renew_266(p_identifier) then
      raise exception 'No se ha podido validar la renovación con esta cuenta.' using errcode='42501';
    end if;
  end if;
  reference:=public.bm_pinto_submit_membership_test($p$)
 ) as changes(signature,needle,replacement) loop
   src:=pg_get_functiondef(patch.signature::regprocedure);
   if array_length(string_to_array(src,patch.needle),1) is distinct from 2 then
     raise exception 'Definición inesperada en %',patch.signature;
   end if;
   execute replace(src,patch.needle,patch.replacement);
 end loop;
end $migration$;

revoke execute on function public.bm_pinto_check_membership_test_renewal(text) from public,anon,authenticated;
revoke execute on function public.bm_pinto_check_public_member(text),
 public.bm_pinto_guest_test_member(text,text),public.bm_pinto_check_membership_renewal_192(text) from public,anon;
grant execute on function public.bm_pinto_check_public_member(text),
 public.bm_pinto_guest_test_member(text,text),public.bm_pinto_check_membership_renewal_192(text) to authenticated;
-- Alta sin cuenta. Los códigos nunca se guardan en claro. La prueba solo sirve
-- para ese documento, correo y temporada. Al expirar se purga en el próximo envío.
create table bm_pinto.signup_codes_266(
 id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(),
 mail_hash bytea not null, document_hash text not null, season text not null,
 code_hash bytea not null, attempts int not null default 0, proof uuid unique, verified_at timestamptz
);
alter table bm_pinto.signup_codes_266 enable row level security;
revoke all on bm_pinto.signup_codes_266 from public,anon,authenticated,service_role;

create function public.bm_pinto_issue_signup_266(p_mail text,p_doc text,p_code text) returns uuid
language plpgsql security definer set search_path='' as $$
declare m bytea:=sha256(convert_to(lower(btrim(p_mail)),'UTF8')); d text:=bm_pinto.key_253(p_doc);
 challenge uuid:=gen_random_uuid();
begin
 perform pg_advisory_xact_lock(266001);
 delete from bm_pinto.signup_codes_266 where created_at<now()-interval '2 hours';
 if exists(select from bm_pinto.signup_codes_266 where mail_hash=m and created_at>now()-interval '60 seconds')
 or (select count(*) from bm_pinto.signup_codes_266 where created_at>now()-interval '1 hour' and (mail_hash=m or document_hash=d))>=5
 or (select count(*) from bm_pinto.signup_codes_266 where created_at>now()-interval '1 hour')>=100
 then return null;end if;
 insert into bm_pinto.signup_codes_266(id,mail_hash,document_hash,season,code_hash)
 values(challenge,m,d,bm_pinto.membership_season_191(),sha256(convert_to(challenge::text||p_code,'UTF8')));
 return challenge;
end $$;
revoke all on function public.bm_pinto_issue_signup_266(text,text,text) from public,anon,authenticated;
grant execute on function public.bm_pinto_issue_signup_266(text,text,text) to service_role;

create function public.bm_pinto_verify_signup_266(p_id uuid,p_code text) returns uuid
language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 update bm_pinto.signup_codes_266 set attempts=attempts+1,
 proof=case when code_hash=sha256(convert_to(id::text||left(p_code,9),'UTF8')) then gen_random_uuid() end
 where id=p_id and proof is null and attempts<5 and created_at>now()-interval '10 minutes'
 returning proof into result;
 if result is not null then update bm_pinto.signup_codes_266 set verified_at=now() where id=p_id;end if;
 return result;
end $$;
revoke all on function public.bm_pinto_verify_signup_266(uuid,text) from public;
grant execute on function public.bm_pinto_verify_signup_266(uuid,text) to anon,authenticated;

create function bm_pinto.require_signup_266(doc text,mail text,ticket uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is not null then
   if lower(btrim(mail))=bm_pinto.account_email_266() then return;end if;
 end if;
 if exists(select from bm_pinto.signup_codes_266 where proof=ticket
   and verified_at>now()-interval '1 hour' and season=bm_pinto.membership_season_191()
   and document_hash=bm_pinto.key_253(doc) and mail_hash=sha256(convert_to(lower(btrim(mail)),'UTF8'))) then return;end if;
 raise exception 'Confirma tu correo para continuar.' using errcode='42501';
end $$;
revoke all on function bm_pinto.require_signup_266(text,text,uuid) from public,anon,authenticated,service_role;

alter function public.bm_pinto_prepare_membership_quote(uuid,text,text) set schema bm_pinto;
alter function public.bm_pinto_submit_membership_request(uuid,text,text,jsonb,text,jsonb) set schema bm_pinto;
revoke all on function bm_pinto.bm_pinto_prepare_membership_quote(uuid,text,text),
 bm_pinto.bm_pinto_submit_membership_request(uuid,text,text,jsonb,text,jsonb)
 from public,anon,authenticated,service_role;

create function public.bm_pinto_prepare_membership_quote(p_id uuid,p_identifier text,p_email text,p_proof uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform bm_pinto.require_signup_266(p_identifier,p_email,p_proof);
 begin
   return bm_pinto.bm_pinto_prepare_membership_quote(p_id,p_identifier,p_email);
 exception when raise_exception or unique_violation then
   raise exception 'No hemos podido validar los datos. Contacta con el club antes de pagar.';
 end;
end $$;

create function public.bm_pinto_submit_membership_request(p_id uuid,p_identifier text,p_kind text,p_profile jsonb,
 p_receipt text,p_privacy jsonb,p_proof uuid default null)
returns text language plpgsql security definer set search_path='' as $$
begin
 if p_kind='new' then
   perform bm_pinto.require_signup_266(p_identifier,p_profile->>'email',p_proof);
 elsif p_kind is distinct from 'renew' then raise exception 'Trámite incorrecto';end if;
 begin
   return bm_pinto.bm_pinto_submit_membership_request(p_id,p_identifier,p_kind,p_profile,p_receipt,p_privacy);
 exception when raise_exception or unique_violation then
   if sqlerrm in ('Formato de justificante no admitido','Adjunta un justificante de hasta 5 MB','Lee el aviso de privacidad antes de enviar la solicitud') then raise;end if;
   raise exception 'No hemos podido validar los datos. Contacta con el club antes de pagar.';
 end;
end $$;
revoke all on function public.bm_pinto_prepare_membership_quote(uuid,text,text,uuid),
 public.bm_pinto_submit_membership_request(uuid,text,text,jsonb,text,jsonb,uuid) from public;
grant execute on function public.bm_pinto_prepare_membership_quote(uuid,text,text,uuid),
 public.bm_pinto_submit_membership_request(uuid,text,text,jsonb,text,jsonb,uuid) to anon,authenticated;

