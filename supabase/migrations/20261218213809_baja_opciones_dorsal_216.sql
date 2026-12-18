begin;
do $$declare old text;updated text;begin
 old:=pg_get_functiondef('public.bm_pinto_player_withdrawal_214(uuid,integer)'::regprocedure);
 updated:=replace(old,'''can_release'',public.bm_pinto_is_admin()', '''can_release'',public.bm_pinto_can_manage_club_204()');
 if updated=old then raise exception 'Revisar permisos de consulta';end if;execute updated;
 old:=pg_get_functiondef('public.bm_pinto_withdraw_player_214(uuid,integer,date,text,boolean,integer)'::regprocedure);
 updated:=replace(old, 'if p_release is null or (p_release and public.bm_pinto_is_admin() is distinct from true) then raise exception ''Solo un administrador puede liberar el dorsal'' using errcode=''42501'';end if;', 'if p_release is null then raise exception ''Selecciona qué hacer con el dorsal'' using errcode=''22023'';end if;');
 if updated=old then raise exception 'Revisar permisos de baja';end if;execute updated;
end $$;
notify pgrst,'reload schema';
commit;
