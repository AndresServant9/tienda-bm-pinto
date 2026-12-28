const fs=require('node:fs'),assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');
const {window:w}=new JSDOM(fs.readFileSync('socios.html','utf8'),{url:'https://example.test',runScripts:'outside-only'});
w.ClubCampaign={load:async()=>({membership:{season:'2026/2027',membershipFee:35,privacyVersion:'test'}})};
w.ClubTransfers={concept:()=>'',render:el=>el.innerHTML='<button></button><button></button>'};
let fee=35,received;
w.fetch=async (url,opt)=>{
 if(String(url).includes('prepare_membership_quote'))return {ok:true,json:async()=>({id:'demo',membership_discount:fee,base_fee:35,review_amount:fee===35?5:0})};
 assert.match(String(url),/submit_membership_request/);
 received=JSON.parse(opt.body);return {ok:true,json:async()=>'SOCIO-PRUEBA-demo'};
};
w.eval(fs.readFileSync('socios.js','utf8'));
(async()=>{
 const $=id=>w.document.getElementById(id),form=$('profile'),receipt=$('receiptStep'),event={preventDefault(){}};
 for(fee of [35,10,0]){
 for(const [k,v] of Object.entries({identifier:'00000002W',fullName:'Demo',town:'Pinto',phone:'600000000',email:'demo@example.test',birth:'1988-01-01'}))form.elements[k].value=v;
 await form.onsubmit(event);
 assert.equal(receipt.hidden,false,$('status').textContent);
 assert.equal(receipt.elements.receipt.required,fee!==35);
 assert.equal($('transferDetails').hidden,fee===35);
 assert.equal(receipt.elements.receipt.closest('label').hidden,fee===35);
 if(fee===35){
 assert.match($('requestSummary').textContent,/5,00.*exceden/);
 assert.equal(receipt.checkValidity(),false);
 receipt.elements.privacyRead.checked=true;
 assert.equal(receipt.checkValidity(),true);
 await receipt.onsubmit(event);
 assert.equal(received.p_receipt,null);
 assert.equal($('status').dataset.kind,'success');
 }else{
 assert.match($('requestSummary').textContent,fee===10?/25,00/:/35,00/);
 }
 }
 console.log('OK 0, 25 y 35 euros, consentimiento y justificante');
 w.close();
})().catch(err=>{console.error(err);process.exitCode=1});
