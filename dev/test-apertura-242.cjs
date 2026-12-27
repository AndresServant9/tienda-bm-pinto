'use strict';
// Ensayo autocontenido, sin servicios externos ni datos de familias.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {randomUUID} = require('node:crypto');
const {createCampaignDatabase} = require('./campaign-database-192.cjs');
const migration = fs.readFileSync(require.resolve('../supabase/migrations/20261227095127_apertura_inscripciones_242.sql'),'utf8');
(async () => {
  const db = await createCampaignDatabase();
  const user = randomUUID();
  const sql = (s,params=[]) => db.query(s,params);
  const receipt = Buffer.from('%PDF-1.4\n%%EOF').toString('base64');
  const submit = (id, day, file) => sql(
    'select public.bm_pinto_submit_owned_registration_with_receipt($1,$2,$3) as ref',
    [id, JSON.stringify({registration_day:day,payment:'single',total:360,member:false,
      players:[{name:'Prueba',category:'Cadete',team:'standard',division:'male',hasKit:true,member:false,payments:[0,200,160]}]}),file]);
  const clock = day => db.exec("create or replace function bm_pinto.campaign_today_191() returns date language sql stable set search_path='' as $$select date '"+day+"'$$;");
  try {
    await db.exec(migration);
    await db.exec(migration);
    // Las llamadas de la misma sentencia comparten el instante de referencia.
    await db.exec(`set role anon;
      do $test$
      begin
        for i in 1..200 loop
          if public.bm_pinto_check_public_member('00000000T') then raise exception 'Socio inesperado'; end if;
        end loop;
        begin
          perform public.bm_pinto_check_public_member('00000000T');
          raise exception 'La consulta 201 debía esperar';
        exception when sqlstate 'PT429' then null;
        end;
      end;
      $test$;
      reset role;
      do $test$
      begin
        update bm_pinto.public_member_lookup_limit set minute_start=date_trunc('second',statement_timestamp())-interval '2 seconds';
        perform public.bm_pinto_check_public_member('00000000T');
      end;
      $test$;`);
    const quota=await sql('select attempts from bm_pinto.public_member_lookup_limit where id=1');
    assert.equal(quota.rows[0].attempts,199);
    await sql("insert into auth.users(id,email,email_confirmed_at) values($1,'familia@example.test',now())",[user]);
    await sql("select set_config('request.jwt.claim.sub',$1,false)",[user]);
    await clock('2027-06-30');
    await db.exec('update bm_pinto.campaign_ui_control_190 set registration_year=2027;update bm_pinto.campaign_windows_191 set registration_enabled=true where start_year=2027');
    await submit(randomUUID(),'2027-06-30',null);
    await clock('2027-07-01');
    const id=randomUUID();
    await assert.rejects(submit(id,'2027-07-01',null),/Adjunta el justificante/);
    const accepted=await submit(id,'2027-07-01',receipt);
    for(let i=0;i<8;i++) await submit(randomUUID(),'2027-07-01',receipt);
    assert.deepEqual((await submit(id,'2027-07-01',receipt)).rows,accepted.rows);
    const limited=scope=>e=>e.code==='PT429' && e.message.endsWith(scope) && +e.detail>0 && +e.detail<=60;
    await assert.rejects(submit(randomUUID(),'2027-07-01',receipt),limited('cuenta'));
    await db.exec("update bm_pinto.registration_tests set received_at=now()-interval '61 minutes'");
    await db.exec("insert into bm_pinto.registration_tests(id,summary) select gen_random_uuid(),summary from (select summary from bm_pinto.registration_tests limit 1) r cross join generate_series(1,399)");
    await submit(randomUUID(),'2027-07-01',receipt);
    await assert.rejects(submit(randomUUID(),'2027-07-01',receipt),limited('club'));
    console.log('PASS 242 · junio, julio, límites por cuenta y club, reintento y vencimiento');
  } finally { await db.close(); }
})().catch(e=>{console.error(e.message,e.where);process.exitCode=1;});
