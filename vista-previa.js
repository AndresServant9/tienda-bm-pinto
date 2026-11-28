/* Datos de demostración exclusivamente para Cloudflare Pages Preview. */
(() => {
 'use strict';if(!location.hostname.endsWith('.tienda-bm-pinto.pages.dev')&&!(location.hostname==='127.0.0.1'&&location.port==='8150'))return;
 const original=window.fetch.bind(window),family='16600000-0000-4000-8000-000000000001',admin='16600000-0000-4000-8000-000000000003',reg='16600000-0000-4000-8000-000000000010',player='16600000-0000-4000-8000-000000000011';
 const amounts=[{schedule:'standard',installment:1,amount:160,due_on:'2027-07-01',status:'confirmed',confirmed_at:'2027-06-25T10:00:00Z',receipt_received_at:'2027-06-24T10:00:00Z'},{schedule:'standard',installment:2,amount:400,due_on:'2027-09-15',status:'pending'},{schedule:'standard',installment:3,amount:280,due_on:'2027-12-24',status:'pending'}];
 const plan={total:840,confirmed:160,in_review:0,pending:680,mode:'split',player_names:['Ana de ejemplo','Pablo de ejemplo'],installments:amounts};
 const summary={players:[{name:'Ana de ejemplo',category:'Infantil',division:'female',hasKit:false,payments:[80,200,160],equipment:{role:'player',shirt:'M',trousers:'M',printName:'ANA'}},{name:'Pablo de ejemplo',category:'Alevín',division:'male',hasKit:false,payments:[80,200,120],equipment:{role:'player',shirt:'S',trousers:'S',printName:'PABLO'}}],total:840,payment:'split'};
 const member={id:'16600000-0000-4000-8000-000000000020',profile:{fullName:'Responsable de ejemplo',email:'familia@example.test'},full_name:'Responsable de ejemplo',season:'2027/2028',kind:'renew',fee:35,received_at:'2027-06-24T10:00:00Z',awaiting_receipt:false,approved_at:null,rejected_at:null,is_campaign:true,card_state:null};
 const enrollment={id:reg,categories:['Infantil','Alevín'],received_at:'2027-06-24T10:00:00Z',summary,payments:plan},order={id:'16600000-0000-4000-8000-000000000030',order_id:'16600000-0000-4000-8000-000000000030',reference:'DEMO-ROPA-01',created_at:'2027-06-25T10:00:00Z',recipient:'Familia de ejemplo',total_cents:5700,payment_status:'receipt_received',lines:[{garment:'Chaqueta de chándal',size:'M',quantity:1}]};
 const players=[{id:player,name:'Ana de ejemplo',birth:'2014-04-15',category:'Infantil',family_name:'Familia de ejemplo'},{id:'16600000-0000-4000-8000-000000000012',name:'Pablo de ejemplo',birth:'2016-03-12',category:'Alevín',family_name:'Familia de ejemplo'}];
 function dossier(id){const p=players.find(p=>p.id===id)||players[0];return {player:{...p,profile:{sports:{category:p.category,division:id===player?'female':'male',dorsal:id===player?31:32},details:{address:'Calle ficticia',town:'Pinto'}}},family:{id:family,name:'Familia de ejemplo'},siblings:players,contacts:[{id:'mother',name:'Responsable de ejemplo',relationship:'mother',email:'familia@example.test',confirmed:true,has_account:true}],orders:[order],orders_scope:'family',registrations:[{registration_id:reg,player:{category:p.category},shared:true,payments:plan}],memberships:[],membership_state:{season:'2027/2028',player:{status:'not_found',is_member:false},guardians:[{name:'Responsable de ejemplo',relationship:'mother'}],contacts:{mother:{status:'active',is_member:true}}},is_minor:true,admin:false};}
 const answer=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
 window.fetch=async(input,init={})=>{
  const url=new URL(typeof input==='string'?input:input.url,location.href);if(url.origin===location.origin)return original(input,init);if(!url.hostname.endsWith('.supabase.co'))return answer({message:'Vista previa: conexión externa desactivada.'},403);
  let body={};try{body=JSON.parse(init.body||'{}');}catch{}
  const headers=new Headers(init.headers||{}),bearer=headers.get('authorization')||'',who=bearer.includes('preview-admin')?'admin':bearer.includes('preview-family')?'family':null;
  const user=type=>({id:type==='admin'?admin:family,email:type==='admin'?'admin@example.test':'familia@example.test',email_confirmed_at:'2027-06-01T10:00:00Z',user_metadata:{full_name:type==='admin'?'Administrador de ejemplo':'Familia de ejemplo'}});
  if(url.pathname==='/auth/v1/token'){const type=body.email==='admin@example.test'||body.refresh_token==='preview-admin-refresh'?'admin':body.email==='familia@example.test'||body.refresh_token==='preview-family-refresh'?'family':null;if(!type)return answer({message:'Usa familia@example.test o admin@example.test. No se admiten cuentas reales en esta demostración.'},400);return answer({access_token:'preview-'+type,refresh_token:'preview-'+type+'-refresh',expires_in:3600,token_type:'bearer',user:user(type)});}
  if(url.pathname==='/auth/v1/user')return who?answer(user(who)):answer({message:'Inicia sesión con una cuenta de demostración.'},401);
  if(url.pathname==='/auth/v1/logout')return answer({});
  if(url.pathname.startsWith('/auth/'))return answer({message:'Vista previa sin registro, contraseñas nuevas ni correos.'},403);
  if(!who)return answer({message:'Inicia sesión en la demostración.'},401);
  const method=url.pathname.split('/').pop();
  const responses={bm_pinto_is_admin:who==='admin',bm_pinto_family_players:players,bm_pinto_my_registration_tests:[enrollment],bm_pinto_my_membership_requests:[member],bm_pinto_my_orders:[order],bm_pinto_my_registration_dorsals:players.map((p,i)=>({registration_id:reg,player_index:i,number:31+i})),bm_pinto_my_registration_test_receipt_rejections:[],bm_pinto_my_registration_test_membership_discount:{discount:0},bm_pinto_my_registration_history:[],bm_pinto_admin_registration_history:[]};
  if(Object.hasOwn(responses,method))return answer(responses[method]);
  if(method==='bm_pinto_player_dossier')return answer({...dossier(body.p_player_id),admin:who==='admin'});
  if(who==='admin'){
   if(method==='bm_pinto_list_registration_tests')return answer([enrollment]);
   if(method==='bm_pinto_registration_test_payment_states')return answer([{id:reg,payment_flags:{...plan,account_linked:true,account_email:'familia@example.test'}}]);
   if(method==='bm_pinto_registration_test_payments')return answer(plan);
   if(method==='bm_pinto_review_membership_test'&&!body.p_id)return answer([member,{...member,id:'16600000-0000-4000-8000-000000000021',profile:{fullName:'Socio de ejemplo',email:'socio@example.test'},approved_at:'2027-06-24T10:00:00Z',card_state:'failed'}]);
   if(method==='bm_pinto_membership_card_routes')return answer({});if(method==='bm_pinto_manage_membership_requests'&&!body.p_id)return answer([]);
  }
  return answer({message:'Esta acción está desactivada en la demostración. No se modifican datos ni se envían correos.'},403);
 };
 function banner(){const p=document.createElement('p');p.textContent='VISTA PREVIA · Personas ficticias · Sin compras, correos ni cambios reales. Familia: familia@example.test · Admin: admin@example.test';p.style.cssText='margin:0;padding:10px 16px;background:#fff1bd;color:#352700;font:14px system-ui;line-height:1.5;text-align:center';document.body.prepend(p);}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',banner,{once:true});else banner();
})();
