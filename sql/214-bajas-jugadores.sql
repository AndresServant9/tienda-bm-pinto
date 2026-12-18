-- Baja deportiva por temporada; conserva cuentas, cuotas y sesiones guardadas.
begin;
create table bm_pinto.player_withdrawals_214 (
 season_year integer not null, player_key text not null, aliases text[] not null,
 withdrawn_on date not null, reason text not null check(length(reason)<=300),
 actor uuid not null references auth.users(id), changed_at timestamptz not null default now(),
 version integer not null default 1, primary key(season_year,player_key)
);
create table bm_pinto.withdrawal_dorsals_214 (
 assignment_id uuid primary key references bm_pinto.dorsal_assignments(id),
 season_year integer not null, player_key text not null, reserved_until date,
 released_at timestamptz, released_by uuid references auth.users(id)
);
create table bm_pinto.withdrawal_audit_214 (
 id bigint generated always as identity primary key, season_year integer not null,
 player_key text not null, action text not null, actor uuid not null references auth.users(id),
 recorded_at timestamptz not null default now(), details jsonb not null
);
do $$declare t text;begin foreach t in array array['player_withdrawals_214','withdrawal_dorsals_214','withdrawal_audit_214'] loop
 execute format('alter table bm_pinto.%I enable row level security',t);
 execute format('revoke all on bm_pinto.%I from public,anon,authenticated',t);end loop;end $$;
create function bm_pinto.eligible_player_214(p_aliases text[],p_day date) returns boolean language sql stable set search_path='' as $$
 select not exists(select 1 from bm_pinto.player_withdrawals_214 w where w.season_year=(select start_year from bm_pinto.campaign_release_state where singleton) and w.aliases && p_aliases and w.withdrawn_on<=p_day)
$$;
revoke all on function bm_pinto.eligible_player_214(text[],date) from public,anon,authenticated;
-- Captura la consulta original para consultar fechas anteriores a la baja.
do $$begin execute 'create view bm_pinto.coach_roster_base_214 as '||pg_get_viewdef('bm_pinto.coach_roster_182'::regclass,true);end $$;
revoke all on bm_pinto.coach_roster_base_214 from public,anon,authenticated;
create or replace view bm_pinto.coach_roster_182 as select * from bm_pinto.coach_roster_base_214 where bm_pinto.eligible_player_214(aliases,(now() at time zone 'Europe/Madrid')::date);
-- Ediciones acotadas: no se cambian permisos ni la lectura de sesiones ya guardadas.
do $$declare sig text;old text;updated text;begin
 sig:='public.bm_pinto_coach_attendance_session_182(text,date,text)';old:=pg_get_functiondef(sig::regprocedure);
 updated:=replace(old,'from bm_pinto.coach_roster_182 where team_key=p_team_key and start_date<=p_day','from bm_pinto.coach_roster_base_214 where team_key=p_team_key and start_date<=p_day and bm_pinto.eligible_player_214(aliases,p_day)');
 if updated=old then raise exception 'Revisar función de sesiones antes de actualizar';end if;execute updated;
 sig:='public.bm_pinto_coach_find_players_182(text,text)';old:=pg_get_functiondef(sig::regprocedure);
 updated:=replace(old,'where team_key<>p_team_key and strpos','where bm_pinto.eligible_player_214(aliases,(now() at time zone ''Europe/Madrid'')::date) and team_key<>p_team_key and strpos');
 if updated=old then raise exception 'Revisar búsqueda de jugadores';end if;execute updated;
 sig:='public.bm_pinto_coach_teams_182()';old:=pg_get_functiondef(sig::regprocedure);
 updated:=replace(old,'from bm_pinto.coach_attendance_roster_181','from bm_pinto.coach_attendance_roster_181 where bm_pinto.eligible_player_214(aliases,(now() at time zone ''Europe/Madrid'')::date)');
 if updated=old then raise exception 'Revisar listado de equipos';end if;execute updated;
 sig:='public.bm_pinto_coach_set_member_182(text,text,boolean,integer,date)';old:=pg_get_functiondef(sig::regprocedure);
 updated:=replace(old,'if not found or player.team_key=p_team_key then','if not found or player.team_key=p_team_key or not bm_pinto.eligible_player_214(player.aliases,(now() at time zone ''Europe/Madrid'')::date) then');
 if updated=old then raise exception 'Revisar incorporación de jugadores';end if;execute updated;
end $$;
create function bm_pinto.withdrawal_target_214(p_player_id uuid,p_history_row integer) returns jsonb language plpgsql stable set search_path='' as $$
declare p bm_pinto.family_players;h bm_pinto.registration_history;y integer;keys text[];k text;begin
 select start_year into y from bm_pinto.campaign_release_state where singleton;
 if (p_player_id is null)=(p_history_row is null) then raise exception 'Selecciona una ficha' using errcode='22023';end if;
 if p_player_id is not null then
 select * into strict p from bm_pinto.family_players where id=p_player_id;
 k:='p:'||p.id::text;keys:=array[k];
 select keys||coalesce(array_agg('h:'||encode(sha256(convert_to(jsonb_build_array(hh.source_spreadsheet,hh.source_sheet,hh.source_row)::text,'UTF8')),'hex')),'{}'::text[]) into keys from bm_pinto.family_history_players l join bm_pinto.registration_history hh on hh.source_row=l.source_row where l.player_id=p.id;
 else
 select * into strict h from bm_pinto.registration_history where source_row=p_history_row and is_current and season=y::text||'/'||(y+1)::text;
 select player_id into p_player_id from bm_pinto.family_history_players where source_row=p_history_row;
 if p_player_id is not null then return bm_pinto.withdrawal_target_214(p_player_id,null);end if;
 k:='h:'||encode(sha256(convert_to(jsonb_build_array(h.source_spreadsheet,h.source_sheet,h.source_row)::text,'UTF8')),'hex');keys:=array[k];end if;
 return jsonb_build_object('key',k,'aliases',keys,'season_year',y,'name',coalesce(p.full_name,h.profile->>'name'));
end $$;
create function public.bm_pinto_player_withdrawal_214(p_player_id uuid default null,p_history_row integer default null) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare t jsonb;w bm_pinto.player_withdrawals_214;begin
 perform bm_pinto.require_management_204();t:=bm_pinto.withdrawal_target_214(p_player_id,p_history_row);
 select * into w from bm_pinto.player_withdrawals_214 where season_year=(t->>'season_year')::integer and aliases && array(select jsonb_array_elements_text(t->'aliases'));
 return jsonb_build_object('season',(t->>'season_year')||'/'||((t->>'season_year')::integer+1)::text,'today',(now() at time zone 'Europe/Madrid')::date,'end_date',make_date((t->>'season_year')::integer+1,6,30),'version',coalesce(w.version,0),'withdrawn_on',w.withdrawn_on,'reason',w.reason,'can_release',public.bm_pinto_is_admin(),'dorsals',(select coalesce(jsonb_agg(jsonb_build_object('number',a.number,'released',a.state='released','reserved_until',d.reserved_until)),'[]') from bm_pinto.withdrawal_dorsals_214 d join bm_pinto.dorsal_assignments a on a.id=d.assignment_id where d.season_year=w.season_year and d.player_key=w.player_key));
end $$;
create function public.bm_pinto_withdraw_player_214(p_player_id uuid,p_history_row integer,p_day date,p_reason text,p_release boolean,p_expected integer) returns jsonb language plpgsql security definer set search_path='' as $$
declare t jsonb;w bm_pinto.player_withdrawals_214;y integer;keys text[];k text;actor uuid;begin
 perform bm_pinto.require_management_204();actor:=bm_pinto.verified_family_user();
 if p_release is null or (p_release and public.bm_pinto_is_admin() is distinct from true) then raise exception 'Solo un administrador puede liberar el dorsal' using errcode='42501';end if;
 t:=bm_pinto.withdrawal_target_214(p_player_id,p_history_row);y:=(t->>'season_year')::integer;keys:=array(select jsonb_array_elements_text(t->'aliases'));k:=t->>'key';
 if p_day is null or p_day<make_date(y,7,1) or p_day>least((now() at time zone 'Europe/Madrid')::date,make_date(y+1,6,30)) or p_reason is null or length(btrim(p_reason))>300 then raise exception 'Revisa la fecha y el motivo' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended(y::text,214));
 select * into w from bm_pinto.player_withdrawals_214 where season_year=y and aliases && keys for update;
 if p_expected is null or coalesce(w.version,0)<>p_expected then raise exception 'La ficha ha cambiado. Actualízala.' using errcode='PT409';end if;
 if w.version is not null then
 if not p_release or p_day<>w.withdrawn_on then raise exception 'La baja ya está registrada. Puedes liberar el dorsal reservado.' using errcode='22023';end if;k:=w.player_key;
 else
 insert into bm_pinto.player_withdrawals_214(season_year,player_key,aliases,withdrawn_on,reason,actor) values(y,k,keys,p_day,btrim(p_reason),actor);
 end if;
 -- Sólo enlaces exactos de ficha/inscripción/archivo; nunca por nombre o DNI compartido.
 insert into bm_pinto.withdrawal_dorsals_214(assignment_id,season_year,player_key,reserved_until)
 select distinct a.id,y,k,make_date(y+1,6,30) from bm_pinto.dorsal_assignments a where a.season_year=y and a.state<>'released' and (
 exists(select 1 from bm_pinto.registration_dorsals d join bm_pinto.family_registration_players l on l.registration_id=d.registration_id and l.player_index=d.player_index where d.assignment_id=a.id and ('p:'||l.player_id::text)=any(keys))
 or exists(select 1 from bm_pinto.dorsal_player_links d join bm_pinto.registration_history h on h.player_key=d.source_player_key where d.assignment_id=a.id and ('h:'||encode(sha256(convert_to(jsonb_build_array(h.source_spreadsheet,h.source_sheet,h.source_row)::text,'UTF8')),'hex'))=any(keys))) on conflict do nothing;
 if p_release then
 if exists(select 1 from bm_pinto.withdrawal_dorsals_214 wd join bm_pinto.registration_dorsals rd on rd.assignment_id=wd.assignment_id join bm_pinto.family_registration_players l on l.registration_id=rd.registration_id and l.player_index=rd.player_index where wd.season_year=y and wd.player_key=k and not ('p:'||l.player_id::text)=any(keys)) then raise exception 'El dorsal tiene otro jugador vinculado. Revisión del club necesaria.' using errcode='PT409';end if;
 update bm_pinto.dorsal_assignments a set state='released' from bm_pinto.withdrawal_dorsals_214 d where d.assignment_id=a.id and d.season_year=y and d.player_key=k;
 update bm_pinto.withdrawal_dorsals_214 set reserved_until=null,released_at=now(),released_by=actor where season_year=y and player_key=k and released_at is null;
 end if;
 if w.version is not null then update bm_pinto.player_withdrawals_214 set version=version+1,changed_at=now() where season_year=y and player_key=k;end if;
 insert into bm_pinto.withdrawal_audit_214(season_year,player_key,action,actor,details) values(y,k,case when w.version is null then 'withdrawn' else 'dorsal_released' end,actor,jsonb_build_object('day',p_day,'release',p_release,'reason',btrim(p_reason)));
 return public.bm_pinto_player_withdrawal_214(p_player_id,p_history_row);
end $$;
revoke all on function bm_pinto.withdrawal_target_214(uuid,integer) from public,anon,authenticated;
revoke all on function public.bm_pinto_player_withdrawal_214(uuid,integer),public.bm_pinto_withdraw_player_214(uuid,integer,date,text,boolean,integer) from public,anon,authenticated;
grant execute on function public.bm_pinto_player_withdrawal_214(uuid,integer),public.bm_pinto_withdraw_player_214(uuid,integer,date,text,boolean,integer) to authenticated;
notify pgrst,'reload schema';
commit;
