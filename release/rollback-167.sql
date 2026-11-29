-- Desactiva la entrega 167 conservando datos y todas las funciones anteriores.
begin;
do $$declare t text;signature text;begin
 foreach t in array array['registration_tests','registration_test_payment_reviews','membership_test_child_discounts','membership_test_requests'] loop
 if to_regclass('bm_pinto.'||t) is not null then execute format('drop trigger if exists app_activity_167 on bm_pinto.%I',t);end if;end loop;
 drop trigger if exists guard_player_season_167 on bm_pinto.family_registration_players;
 foreach signature in array array['public.bm_pinto_player_activity(uuid)','public.bm_pinto_player_renewal_context(uuid)','public.bm_pinto_member_card_for_download(uuid)','public.bm_pinto_identity_cases()','public.bm_pinto_review_identity_case(text,text,text)','public.bm_pinto_notice_reads(text,boolean)'] loop
 if to_regprocedure(signature) is not null then execute 'revoke execute on function '||signature||' from authenticated';end if;end loop;
end;$$;
notify pgrst,'reload schema';commit;
