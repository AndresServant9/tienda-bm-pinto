const assert=require('node:assert/strict'),fs=require('node:fs'),{JSDOM}=require('jsdom'),campaign=require('../temporada-club.js');
(async()=>{const dom=new JSDOM(fs.readFileSync('inscripciones.html','utf8'),{url:'https://example.test/inscripciones',runScripts:'outside-only'}),w=dom.window,d=w.document,tick=()=>new Promise(r=>setTimeout(r,0));w.Date=class extends Date{constructor(...a){super(...(a.length?a:['2026-09-20T12:00:00Z']))}};w.structuredClone=structuredClone;w.AbortSignal=AbortSignal;w.HTMLElement.prototype.scrollIntoView=function(){};w.ClubAuth={current:()=>null,getSession:async()=>null,subscribe:()=>{}};w.ClubCampaign={...campaign,load:async()=>({registration:{...campaign.season(2026,campaign.defaults),open:true}})};w.fetch=async()=>({ok:true,json:async()=>({available:[12,20],own_number:null})});try{for(const f of ['dorsales.js','dorsal-picker.js','transferencias.js','justificantes.js','inscripcion.js','inscripcion-pasos.js'])w.eval(fs.readFileSync(f,'utf8'));for(let i=0;i<10;i++)await tick();const p=d.querySelector('.player'),field=name=>p.querySelector('[name="'+name+'"]'),change=(name,value)=>{field(name).value=value;field(name).dispatchEvent(new w.Event('change',{bubbles:true}));};change('playerName','Ana Prueba');change('birth','2015-02-01');change('division','female');for(let i=0;i<8;i++)await tick();change('dorsal','12');field('noPlayerId').checked=true;field('noPlayerId').dispatchEvent(new w.Event('change',{bubbles:true}));for(const [name,value]of Object.entries({address:'Domicilio de prueba',town:'Pinto',registeredInPinto:'Sí',hasKit:'yes',hasHealth:'no',outings:'No',transport:'No',images:'No'}))change(name,value);const form=d.getElementById('registration');for(const [name,value]of Object.entries({contact:'Familia de ejemplo',contactIdentifier:'00000000T',email:'familia@example.test',phone:'600000000'}))form.elements[name].value=value;form.elements.privacyRead.checked=true;assert.equal(form.checkValidity(),true);const contact=d.getElementById('contactFields'),next=d.querySelector('.registration-step-actions button:last-child');
assert.ok(!contact.closest('[hidden]'));
next.click();
assert.ok(contact.closest('[hidden]'));
assert.ok(!form.elements.privacyRead.closest('[hidden]'));
d.querySelector('.registration-progress button').click();
assert.ok(!contact.closest('[hidden]'));
assert.equal(form.elements.phone.value,'600000000');
next.click();
await form.onsubmit(new w.Event('submit',{cancelable:true}));assert.equal(d.getElementById('summary').hidden,false);const bank=d.getElementById('transferDetails');assert.match(bank.textContent,/CUOTA/);assert.match(bank.textContent,/Ana Prueba/);assert.ok([...bank.querySelectorAll('button')].some(b=>b.textContent==='Copiar concepto'));assert.ok(d.querySelector('#summary > #paymentChoice'));
const split=form.elements.payment[1],single=form.elements.payment[0],amount=d.getElementById('payNow').textContent;
function checkConcept(){
 const buttons=[...d.querySelectorAll('#summary button')].filter(b=>b.textContent==='Copiar concepto');
 assert.equal(buttons.length,1);
 assert.ok(bank.contains(buttons[0]));
 assert.doesNotMatch(d.querySelector('#breakdown').textContent,/Concepto de transferencia/);
}
checkConcept();
split.click();
checkConcept();
assert.match(bank.textContent,/Pago 1/);
assert.notEqual(d.getElementById('payNow').textContent,amount);
assert.equal(d.getElementById('summary').hidden,false);
single.click();
assert.equal(d.getElementById('payNow').textContent,amount);
assert.match(bank.textContent,/Pago único/);
console.log('PASS 219 inscripción: resumen real, nombre del jugador y copia del concepto junto al IBAN.');}finally{w.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
