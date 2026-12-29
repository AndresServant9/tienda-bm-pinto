const {PGlite}=require('@electric-sql/pglite');
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
 const db=new PGlite();
 try{
  await db.exec(`
   create role anon; create role authenticated;
   create schema bm_pinto;
   create function bm_pinto.verified_family_user() returns uuid language sql as $$select current_setting('test.actor')::uuid$$;
   create table bm_pinto.family_players(id int,full_name text,profile jsonb,personal_account uuid,birth date,family_id int);
   create table bm_pinto.family_accounts(family_id int,user_id uuid);
   set test.actor='11111111-1111-4111-8111-111111111111';
   insert into bm_pinto.family_accounts values (1,bm_pinto.verified_family_user());
   insert into bm_pinto.family_players values
    (1,'A','{}',null,current_date-1000,1),
    (2,'B','{}',null,current_date-1000,2),
    (3,'C','{}',null,current_date-8000,1),
    (4,'D','{}',bm_pinto.verified_family_user(),current_date-8000,2);
  `);
  await db.exec(fs.readFileSync('supabase/migrations/20261229220000_mis_jugadores_259.sql','utf8'));
  await db.exec('set role authenticated');
  const list=async()=> (await db.query('select public.bm_pinto_my_players_259() as items')).rows[0].items.map(x=>x.id);
  assert.deepEqual(await list(),[1,4]);
  await db.exec("set test.actor='22222222-2222-4222-8222-222222222222'");
  assert.deepEqual(await list(),[]);
  await db.exec('set role anon');
  await assert.rejects(list(),{code:'42501'});
  console.log('PASS 259: familia, mayoría de edad, cuenta personal y acceso anónimo');
 }finally{await db.close();}
})().catch(e=>{console.error(e.message);process.exitCode=1});
async function testFamilyLink(){
 const {JSDOM}=require('jsdom');
 const source=new JSDOM(fs.readFileSync('mis-inscripciones.html','utf8'),{url:'https://example.test/mis-inscripciones'});
 const url=source.window.document.querySelector('a[href*="ficha-jugador"]').href;
 source.window.close();
 for(const admin of [true,false]){
  const dom=new JSDOM(fs.readFileSync('ficha-jugador.html','utf8'),{url,runScripts:'outside-only'});
  const w=dom.window,d=w.document,calls=[];
  try{
   w.ClubAuth={getSession:async()=>({user:{id:'demo'}}),subscribe:()=>{},canManageClub:async()=>admin,
    authorized:async route=>{calls.push(route);return [{name:'Menor de ejemplo',id:1}]}};
   w.eval(fs.readFileSync('ficha-jugador.js','utf8'));
   await new Promise(resolve=>setTimeout(resolve,25));
   assert.deepEqual(calls,['/rest/v1/rpc/bm_pinto_my_players_259']);
   assert.equal(d.querySelector('#playerTitle').textContent,'Fichas de mi familia');
   assert.equal(d.querySelector('#familyRoster').hidden,false);
   assert.match(d.querySelector('#familyRosterEntries a').href,/return=familia/);
   assert.match(d.querySelector('#backToPlayers').href,/mis-inscripciones.html$/);
  }finally{w.close()}
 }
 console.log('PASS 259: Mis inscripciones abre solo la familia para ambos perfiles');
}
testFamilyLink().catch(e=>{console.error(e.message);process.exitCode=1});
