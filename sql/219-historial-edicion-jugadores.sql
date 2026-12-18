begin;
create function public.bm_pinto_player_edit_history_219(p_player_id uuid default null,p_history_row integer default null,p_offset integer default 0) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare t jsonb;keys text[];begin
 perform bm_pinto.require_management_204();if p_offset is null or p_offset<0 or p_offset>100000 then raise exception 'Página no válida' using errcode='22023';end if;
 t:=bm_pinto.withdrawal_target_214(p_player_id,p_history_row);keys:=array(select jsonb_array_elements_text(t->'aliases'));
 return jsonb_build_object('total',(select count(*) from bm_pinto.player_edit_audit_218 where player_key=any(keys)),'rows',(select coalesce(jsonb_agg(x.row_data order by x.id desc),'[]') from (select a.id,jsonb_build_object('at',a.changed_at,'actor',coalesce(nullif(btrim(u.raw_user_meta_data->>'full_name'),''),nullif(btrim(u.raw_user_meta_data->>'store_name'),''),u.email,'Cuenta del club'),'changes',(select coalesce(jsonb_agg(jsonb_build_object('field',v.key,'before',a.before_data->v.key,'after',v.value) order by v.key),'[]') from jsonb_each(a.after_data)v where v.value is distinct from a.before_data->v.key)) row_data from bm_pinto.player_edit_audit_218 a left join auth.users u on u.id=a.actor where a.player_key=any(keys) order by a.id desc limit 25 offset p_offset)x));
end $$;
revoke all on function public.bm_pinto_player_edit_history_219(uuid,integer,integer) from public,anon,authenticated;
grant execute on function public.bm_pinto_player_edit_history_219(uuid,integer,integer) to authenticated;
notify pgrst,'reload schema';commit;
