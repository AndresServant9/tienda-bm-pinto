-- Solo datos sintéticos del Docker de Pinto. Se conservan las pruebas anteriores en otra familia.
begin;
do $$
declare
 u uuid; fam uuid; other uuid; lucas uuid; vera uuid;
 r uuid:='00000271-0000-4000-8000-000000000001';
 a uuid:='00000271-0000-4000-8000-000000000002';
 b uuid:='00000271-0000-4000-8000-000000000003';
begin
 select x.id,fa.family_id into strict u,fam from auth.users x join bm_pinto.family_accounts fa on fa.user_id=x.id
 where x.email='familia@example.test';
 if not exists(select from bm_pinto.registration_tests t join bm_pinto.registration_test_owners o on o.registration_id=t.id
 where t.id=r and o.user_id=u and t.summary->'players'->0->>'name'='Lucas de prueba') then raise exception 'Falta la demo de pagos';end if;
 if exists(select from bm_pinto.family_registration_players l join bm_pinto.family_players p on p.id=l.player_id
 where l.registration_id=r and p.family_id=fam and p.identity_key='pagos-demo-lucas') then return;end if;
 if exists(select from bm_pinto.family_registration_players where registration_id=r) then raise exception 'Vínculo inesperado';end if;
 if (select count(*) from bm_pinto.activity_parties_200 where id in(a,b) and account_id=u)<>2 then raise exception 'Actividades inesperadas';end if;
 insert into bm_pinto.families(name) values('Archivo de ensayos locales 276') returning id into other;
 update bm_pinto.family_players set family_id=other where family_id=fam and personal_account is null
 and (identity_key,full_name) in (('pruebas-ana','Ana de ejemplo'),('pruebas-pablo','Pablo de ejemplo'))
 and not exists(select from bm_pinto.family_registration_players l where l.player_id=family_players.id)
 and not exists(select from bm_pinto.family_history_players h where h.player_id=family_players.id);
 -- Se retira solo el vínculo de la prueba de archivo. Permanecen su inscripción, sus cuotas y su justificante.
 delete from bm_pinto.registration_test_owners o using bm_pinto.registration_tests t
 where o.user_id=u and o.registration_id=t.id and t.id='0a0490af-da59-598f-8098-208381b07ffe'
 and t.summary->'players'->0->>'name'='Ensayo Archivo 4';
 update bm_pinto.activity_parties_200 p set account_id=null,family_id=other,scope_key='f:'||other
 from bm_pinto.activities_200 act where act.id=p.activity_id and act.title='Ensayo Archivo 4' and act.season='2023/2024'
 and p.account_id=u and p.label='Ensayo Archivo 4';
 insert into bm_pinto.family_players(family_id,full_name,birth,identity_key,profile) values
 (fam,'Lucas de prueba','2013-04-02','pagos-demo-lucas','{"sports":{"team":"standard","category":"Infantil","division":"male"},"details":{"town":"Pinto","playerId":""}}') returning id into lucas;
 insert into bm_pinto.family_players(family_id,full_name,birth,identity_key,profile) values
 (fam,'Vera de prueba','2016-05-01','pagos-demo-vera','{"sports":{"team":"standard","category":"Alevín","division":"female"},"details":{"town":"Pinto","playerId":""}}') returning id into vera;
 insert into bm_pinto.family_registration_players(registration_id,player_index,player_id) values(r,0,lucas);
 update bm_pinto.activity_parties_200 set account_id=null,family_id=fam,scope_key='f:'||fam where id in (a,b);
 update bm_pinto.activity_entries_200 set player_id=vera,participant_key='p:'||vera where party_id=a and name='Vera de prueba' and player_id is null;
 if not found then raise exception 'Revisar participante del torneo';end if;
end$$;
commit;
