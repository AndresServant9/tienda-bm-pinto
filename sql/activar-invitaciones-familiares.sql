-- Desde la migración 261, la activación es automática. Este archivo solo comprueba el estado.
select exists(select from pg_trigger where tgrelid='bm_pinto.family_invites_260'::regclass
 and tgname='dispatch_invite_261' and tgenabled in ('O','A')) as envio_al_invitar,
 not exists(select from cron.job where jobname='invitaciones-familiares-260') as sin_sondeo;
