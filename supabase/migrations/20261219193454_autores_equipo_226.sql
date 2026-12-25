-- Incluye autores con acceso administrativo. La consulta sigue exigiendo require_coach_179().
insert into bm_pinto.stats_team_readers_224(reader_id,team,season,federation)
select distinct s.owner_id,s.team,s.season,s.federation from bm_pinto.stats_210 s
join auth.users u on u.id=s.owner_id
where not exists(select from bm_pinto.coach_accounts c where c.user_id=s.owner_id)
on conflict do nothing;
