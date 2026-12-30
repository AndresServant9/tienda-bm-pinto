const assert = require('node:assert/strict');
const fs = require('node:fs');
const html = fs.readFileSync(require.resolve('../club-tienda.js'), 'utf8');
const source = html.slice(html.indexOf('async function guestTestRpc('), html.indexOf("clubRequest('/rest/v1/rpc/bm_pinto_checkout_live', {body:{}}).then", html.indexOf('async function submitGuestTestOrder(')));
async function check(session, live, prepared, fail = false) {
  const calls = [];
  const request = async (url, opts) => {
    calls.push([url.split('/').pop(), opts.body,opts.token]);
    return {ok: !fail, data: url.endsWith('checkout_live') ? live : true};
  };
  const api = Function('clubSession','checkoutLive','clubRequest','cloudRpc','getGuestCheckoutCode',
    'let guestCheckoutCode="local",checkoutBuyer=clubSession?"buyer":null;const checkoutSession=async()=>clubSession?{access_token:"verified",user:{id:"buyer"}}:null;'+source+';return {checkOrderMembership, submitGuestTestOrder}')(session, prepared && live, request, async (name,body)=>(await request(name,{body})).data, async ()=>'local');
  if (!session) {
    await assert.rejects(api.checkOrderMembership('00000000T'), /Inicia sesión/);
    assert.equal(calls.length,0);
    await api.submitGuestTestOrder({});
    assert.equal(calls.at(-1)[0],'bm_pinto_create_guest_test_order');
    return;
  }
  if (fail) {
    await assert.rejects(api.checkOrderMembership('00000000T'));
    assert.equal(calls.length, 1);
    return;
  }
  assert.equal(await api.checkOrderMembership('00000000T'), true);
  const [route, body] = calls.at(-1);
  if (session && !live) return assert.equal(route,'bm_pinto_check_test_member');
  assert.equal(route,'bm_pinto_guest_test_member');
  assert.equal(calls.at(-1)[2],'verified');
  assert.equal(body.link_code,'local');
  await api.submitGuestTestOrder({});
  assert.equal(calls.at(-1)[1].link_code,body.link_code);
}
(async()=>{
  for(const session of [false,true]) for(const live of [false,true]) for(const prepared of [false,true])
    await check(session,live,prepared);
  await check(true,true,false,true);
  console.log('OK: 9 casos de validación y compra');
})();
