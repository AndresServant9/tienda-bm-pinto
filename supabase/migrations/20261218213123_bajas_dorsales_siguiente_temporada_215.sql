begin;
do $$declare old text;updated text;begin
 old:=pg_get_functiondef('bm_pinto.prepare_registration_dorsals_192(integer)'::regprocedure);
 updated:=replace(old, 'where season_year=source_year and state<>''released''', 'where season_year=source_year and state<>''released'' and not exists(select 1 from bm_pinto.withdrawal_dorsals_214 wd where wd.assignment_id=bm_pinto.dorsal_assignments.id)');
 updated:=replace(updated, 'and source.state<>''released''', 'and source.state<>''released'' and not exists(select 1 from bm_pinto.withdrawal_dorsals_214 wd where wd.assignment_id=source.id)');
 if updated=old then raise exception 'Revisar preparación de dorsales';end if;execute updated;
 old:=pg_get_functiondef('public.bm_pinto_withdraw_player_214(uuid,integer,date,text,boolean,integer)'::regprocedure);
 updated:=replace(old,' insert into bm_pinto.withdrawal_audit_214', $patch$
 -- Quita sólo reservas automáticas futuras; conserva una inscripción futura ya tramitada.
 update bm_pinto.dorsal_assignments target set state='released'
 where target.season_year=y+1 and exists(select 1 from bm_pinto.withdrawal_dorsals_214 wd where wd.season_year=y and wd.player_key=k and target.source_key='carry:'||(y+1)::text||':'||wd.assignment_id::text)
 and target.registration_id is null and not exists(select 1 from bm_pinto.registration_dorsals d where d.assignment_id=target.id);
 insert into bm_pinto.withdrawal_audit_214$patch$);
 if updated=old then raise exception 'Revisar baja deportiva';end if;execute updated;
end $$;
notify pgrst,'reload schema';
commit;
