-- Solo Docker. El resumen sigue devolviendo las inscripciones visibles del usuario.
begin;
do $$
declare src text; marker text:=$needle$'payments',jsonb_build_object('total',r.plan->'total'$needle$;
begin
 if not exists(select from auth.users where email='familia@example.test') then raise exception 'Se requiere la demo local';end if;
 src:=pg_get_functiondef('public.bm_pinto_my_club_summary_188()'::regprocedure);
 if position('/* nombres276 */' in src)>0 then return;end if;
 if position(marker in src)=0 or position($tag$'reason',r.reason$tag$ in src)=0 then raise exception 'Revisar el resumen antes de aplicar';end if;
 src:=replace(src,marker,$body$'payments',jsonb_build_object(
     /* nombres276 */ 'player_names',(select coalesce(jsonb_agg(coalesce(v.full_name,case when o.user_id is not null then s.player->>'name' end) order by s.idx),'[]'::jsonb)
      from bm_pinto.registration_tests t
      cross join lateral jsonb_array_elements(t.summary->'players') with ordinality s(player,idx)
      left join bm_pinto.registration_test_owners o on o.registration_id=t.id and o.user_id=v_actor
      left join bm_pinto.family_registration_players l on l.registration_id=t.id and l.player_index=s.idx-1
      left join visible_players v on v.id=l.player_id
      where t.id=r.id),
     'total',r.plan->'total'$body$);
 src:=replace(src,$tag$'reason',r.reason$tag$,$tag$'reason',r.reason,'rejected_at',r.rejected_at$tag$);
 execute src;
end$$;
commit;
