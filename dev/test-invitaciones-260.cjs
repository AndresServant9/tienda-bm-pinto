'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createDatabase}=require('./database.cjs'),{seedDemoFamily}=require('./seed-family.cjs');
(async()=>{
 const db=await createDatabase(undefined,{roles204:true});
 const first=async(s,args=[])=>Object.values((await db.query(s,args)).rows[0])[0];
 const as=async n=>{
  await db.exec('reset role');
  const id='14000000-0000-4000-8000-00000000000'+n;
  const email=await first('select email from auth.users where id=$1',[id]);
  await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claims',$2,false)",[id,JSON.stringify({sub:id,email})]);
  await db.exec('set role authenticated');
 };
 const list=(management=false)=>first('select public.bm_pinto_invitations_260($1)',[management]);
 const answer=(id,action)=>first('select public.bm_pinto_answer_invitation_260($1,$2)',[id,action]);
 const players=()=>first('select public.bm_pinto_my_players_259()');
 const claim=()=>first('select public.bm_pinto_invite_mail_260()');
 try{
  // Sustitutos locales. No hay servidor de correo ni acceso a red.
  await db.exec(`
   create schema if not exists cron;
   create table cron.job(jobname text);
   insert into cron.job values('invitaciones-familiares-260'),('otro');
   create function cron.unschedule(text) returns void language sql as $$delete from cron.job where jobname=$1$$;
   create schema if not exists vault;
   create table vault.decrypted_secrets(name text,decrypted_secret text);
   insert into vault.decrypted_secrets values('registration_reminder_cron_secret',repeat('x',32));
   create schema if not exists extensions;
   create or replace function extensions.hmac(text,text,text) returns bytea language sql as $$select 'demo'::bytea$$;
   create schema if not exists net;
   create table net.requests(body jsonb);
   create function net.http_post(url text,headers jsonb,body jsonb,timeout_milliseconds int) returns void language sql as $$insert into net.requests values($3)$$;
  `);
  for(const n of [259,260,260,261,261]){
   const dir=path.join(__dirname,'../supabase/migrations');
   await db.exec(fs.readFileSync(path.join(dir,fs.readdirSync(dir).find(x=>x.endsWith('_'+n+'.sql'))),'utf8'));
  }
  const requests=()=>first('select count(*)::int from net.requests');
  assert.equal(await first("select string_agg(jobname,'') from cron.job"),'otro');
  assert.equal(await requests(),0);
  await seedDemoFamily(db);
  assert.equal(await requests(),1);
  await seedDemoFamily(db);
  assert.equal(await requests(),1);
  await db.exec("begin;update bm_pinto.family_invites_260 set queued_at=now()-interval '31 minutes'");
  await as(3);
  const [delayed]=await list(true);
  assert.equal(delayed.retry,true);
  await answer(delayed.id,'retry');
  await db.exec('reset role');
  assert.equal(await requests(),2);
  await db.exec('rollback');
  assert.equal(await requests(),1);
  await db.exec("begin;delete from vault.decrypted_secrets;update bm_pinto.family_invites_260 set mail_state='failed';update bm_pinto.family_invites_260 set mail_state='queued'");
  assert.equal(await first('select mail_state from bm_pinto.family_invites_260'),'failed');
  await db.exec('rollback');
  const family=await first('select family_id from bm_pinto.family_invites_260');
  await db.exec('set role service_role');
  const job=await claim();assert.equal(job.email,'otra@example.test');assert.equal(await claim(),null);
  await first("select public.bm_pinto_invite_mail_260($1,'sent')",[job.id]);
  await as(1);assert.deepEqual(await list(),[]);await assert.rejects(claim);
  await assert.rejects(answer(job.id,'accept'));await assert.rejects(list(true));
  await as(3);assert.deepEqual(await list(true),[]);
  await assert.rejects(first("select public.bm_pinto_link_family_account($1,'otra@example.test')",[family]),/invitación/);
  await as(2);assert.equal((await list()).length,1);assert.equal((await list())[0].players,undefined);
  assert.deepEqual(await players(),[]);
  await db.exec('begin');await answer(job.id,'decline');assert.deepEqual(await list(),[]);await db.exec('rollback');
  await answer(job.id,'accept');assert.deepEqual(await players(),[]);
  await assert.rejects(answer(job.id,'accept'));await assert.rejects(answer(job.id,'approve'));
  await as(3);assert.equal((await list(true))[0].players.split(',').length,2);
  await db.exec('begin');await answer(job.id,'reject');assert.deepEqual(await list(true),[]);await db.exec('rollback');
  await answer(job.id,'approve');assert.deepEqual(await list(true),[]);
  await as(2);assert.equal((await players()).length,2);
  await db.exec('reset role');assert.equal(await requests(),1);
  console.log('PASS 260/261 alta, duplicados, correo simulado, rechazo, aceptación, control del club y acceso a hermanos');
 }finally{await db.close()}
})().catch(e=>{console.error(e.message,e.where,e.stack?.slice(0,320));process.exitCode=1});
