const assert = require('node:assert/strict');
const fs = require('node:fs');
const html = fs.readFileSync(require.resolve('../club-tienda.js'),'utf8');
function extract(name) {
  const start = html.indexOf('async function '+name+'(');
  assert.ok(start >= 0);
  return html.slice(start,html.indexOf('\n}',start)+2);
}
const source = ['checkoutSession','guestTestRpc','submitGuestTestOrder'].map(extract).join('\n');
const signed = {user:{id:'family'},access_token:'fresh'};
async function check(initial,current,refresh,expected) {
  const calls = [];
  const submit=Function('window','checkoutBuyer','clubRequest','getGuestCheckoutCode',
    'let historyUser=null,guestCheckoutCode="local";'+source+';return submitGuestTestOrder;')(
    {ClubAuth:{current:()=>current,getSession:async()=>refresh}},initial,
    async (url,options)=>{calls.push({url,...options});return {ok:true,data:{id:'order'}}},async()=>'local');
  if(!expected) {
    await assert.rejects(submit({}),/sesión|cuenta/);
    assert.equal(calls.length,0);
    return;
  }
  const result=await submit({recipient:'Ejemplo'});
  assert.equal(result.receiptCode,'local');
  assert.equal(calls.length,1);
  assert.equal(calls[0].url,'/rest/v1/rpc/bm_pinto_create_'+expected);
  assert.equal(calls[0].token,refresh?.access_token);
  assert.equal(calls[0].body.link_code,'local');
}
(async()=>{
  await check(null,null,null,'guest_test_order');
  await check('family',{...signed,access_token:'old'},signed,'account_order_232');
  await check('family',signed,null);
  await check('family',null,null);
  await check('other',signed,signed);
  await check(null,signed,signed);
  console.log('OK: invitado, renovación del token, caducidad y cambios de cuenta');
})();
