'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');
const campaign = require('../temporada-club.js');
const read = file => fs.readFileSync(require.resolve('../'+file),'utf8');

async function review(day) {
  const dom = new JSDOM(read('inscripciones.html'), {url:'https://example.test/inscripciones',runScripts:'outside-only'});
  const w = dom.window, d = w.document;
  try {
    w.Date = class extends Date { constructor(...a){super(...(a.length?a:[day+'T12:00:00Z']));} };
    w.AbortSignal=AbortSignal;
    w.structuredClone=structuredClone;
    w.HTMLElement.prototype.scrollIntoView=()=>{};
    const session={user:{email:'familia@example.test'},access_token:'local'};
    w.ClubAuth={current:()=>session,getSession:async()=>session,subscribe:()=>{}};
    w.ClubCampaign={...campaign,load:async()=>({registration:{...campaign.season(2027,campaign.defaults),open:true}})};
    const sent=[];
    let lookups=0;
    w.fetch=async (url,options)=>{
      if(String(url).endsWith('/bm_pinto_dorsal_options'))return {ok:true,json:async()=>({available:[12],own_number:null})};
      if(String(url).endsWith('/bm_pinto_check_public_member')){
        lookups++;
        if(lookups===1)return {ok:false,status:429,json:async()=>({code:'PT429'})};
        return {ok:true,json:async()=>true};
      }
      assert.ok(String(url).endsWith('/bm_pinto_submit_registration_test_details'));
      sent.push(JSON.parse(options.body));
      if(sent.length===1)return {ok:false,status:429,json:async()=>({code:'PT429',message:'Límite horario de la cuenta',details:'1'})};
      if(sent.length===2)return {ok:false,status:429,json:async()=>({code:'PT429',message:'Límite horario del club',details:'12'})};
      return {ok:true,json:async()=>'INS-PRUEBA-'+sent[0].submission_id};
    };
    for(const file of ['dorsales','dorsal-picker','transferencias','justificantes','inscripcion','inscripcion-pasos'])w.eval(read(file+'.js'));
    const tick=()=>new Promise(resolve=>setTimeout(resolve,10));
    await tick();
    const form=d.getElementById('registration'),player=form.querySelector('.player');
    const change=(name,value)=>{
      const field=player.querySelector('[name="'+name+'"]');
      if(field.type==='checkbox')field.checked=value; else field.value=value;
      field.dispatchEvent(new w.Event('change',{bubbles:true}));
    };
    change('playerName','Jugadora de ejemplo');
    change('birth','2016-04-10');
    change('division','female');
    await tick();
    for(const [name,value] of Object.entries({dorsal:'12',noPlayerId:true,address:'Prueba',town:'Pinto',registeredInPinto:'Sí',hasKit:'yes',hasHealth:'no',outings:'No',transport:'No',images:'No'})) change(name,value);
    for(const [name,value] of Object.entries({contact:'Familia de ejemplo',contactIdentifier:'00000000T',email:session.user.email,phone:'600000000'}))form.elements[name].value=value;
    form.elements.privacyRead.checked=true;
    form.elements.member.checked=true;
    d.querySelector('.registration-step-actions button:last-child').click();
    await form.onsubmit(new w.Event('submit',{cancelable:true}));
    assert.equal(lookups,2);
    assert.equal(d.getElementById('summary').hidden,false);
    const field=d.getElementById('firstReceiptField');
    assert.equal(field.hidden,day<'2027-07-01');
    form.elements.payment[1].click();
    assert.equal(field.hidden,true);
    form.elements.payment[0].click();
    assert.equal(field.hidden,day<'2027-07-01');
    if(!field.hidden)return;
    const button=d.getElementById('confirmRegistration'),status=d.getElementById('reviewStatus');
    for(const message of [/tu cuenta.*en 1 minuto /,/muchas inscripciones.*en 12 minutos /,/recibida correctamente/]){
      await button.onclick();
      assert.match(status.textContent,message);
    }
    assert.equal(sent.length,3);
    assert.deepEqual(sent[0],sent[1]);
    assert.deepEqual(sent[1],sent[2]);
    assert.equal(sent[0].first_receipt,null);
    assert.equal(sent[0].submission.players[0].member,true);
  } finally {w.close();}
}
(async()=>{
  await review('2027-06-30');
  await review('2027-07-01');
  console.log('PASS 242 · formulario, avisos de espera y reenvío con el mismo identificador');
})().catch(e=>{console.error(e);process.exitCode=1;});
