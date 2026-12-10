/* Vista previa pública: datos ficticios en memoria, sin sesión ni conexión a Supabase. */
(() => {
 'use strict';
 const fixture=window.ACTIVITY_DEMO_DATA;delete window.ACTIVITY_DEMO_DATA;
 // Volumen de ejemplo solo para esta demo visual: nunca se escribe en la base de datos.
 const clone=x=>JSON.parse(JSON.stringify(x));
 for(const a of fixture.admin.home.activities.filter(a=>['registration','material'].includes(a.mode)&&a.status==='published')){
  const source=fixture.admin.details[a.id]?.parties[0];if(!source)continue;const count=a.mode==='registration'?50:20,rows=[clone(source)];
  for(let i=2;i<=count;i++){
   const p=clone(source),suffix=String(i).padStart(2,'0'),uuid='20000000-0000-4000-8000-'+String(10000+fixture.admin.home.activities.findIndex(x=>x.id===a.id)*1000+i).padStart(12,'0');
   p.id=uuid;p.scope_key='f:'+uuid;p.own=false;p.label='Familia de ejemplo '+suffix;
   p.people=[{key:'p:'+uuid,name:'Jugador de ejemplo '+suffix,team:i%2?'benjamin:mixed':'alevin:male',team_name:i%2?'Benjamines':'Alevín masculino'}];
   p.entries=p.entries.map(e=>({...e,id:uuid,party_id:p.id,participant_key:'p:'+uuid,name:p.people[0].name}));
   p.requests=p.requests.map((r,j)=>({...r,id:uuid+'-request-'+j,party_id:p.id}));p.movements=[];
   if(a.mode==='registration'){
    const confirmed=i%3===0,review=i%3===1;p.balance={...p.balance,charge_cents:5000,confirmed_cents:confirmed?5000:0,review_cents:review?5000:0,pending_cents:confirmed||review?0:5000,credit_cents:0};
    p.payments=confirmed||review?[{id:uuid,kind:'payment',method:confirmed?'cash':'bank',amount_cents:5000,allocated_cents:5000,status:confirmed?'confirmed':'review',paid_on:'2026-12-10',note:'Pago ficticio de ejemplo',has_receipt:false}]:[];
   }
   rows.push(p);
  }
  for(const role of ['coach','admin']){
   fixture[role].details[a.id].parties=clone(rows);fixture[role].details[a.id].total=rows.length;
   for(const p of rows)fixture[role].bills[p.id]={scope:p.scope_key,parties:[{id:p.id,title:a.title,season:a.season,balance:p.balance}]};
  }
  for(const role of ['family','coach','admin']){
   const item=fixture[role].home.activities.find(v=>v.id===a.id);if(!item)continue;
   if(a.mode==='registration'){item.participants=50;item.capacity=60;fixture[role].details[a.id].activity.capacity=60;}
   if(role!=='family'){item.pending_requests=rows.reduce((n,p)=>n+p.requests.filter(r=>r.status==='pending').length,0);item.review_payments=rows.reduce((n,p)=>n+p.payments.filter(x=>x.status==='review').length,0);}
  }
 }
 const people={family:{id:'14000000-0000-4000-8000-000000000001',email:'familia@example.test'},coach:{id:'20000000-0000-4000-8000-000000000004',email:'entrenador@example.test'},admin:{id:'14000000-0000-4000-8000-000000000003',email:'admin@example.test'}};
 let role='family',listeners=[];const current=()=>({user:people[role]}),copy=x=>JSON.parse(JSON.stringify(x));
 const fail=()=>{const e=Error('Esta es una vista previa visual. Los cambios y los pagos estarán disponibles al activar el módulo.');e.code='PT422';e.serverMessage=e.message;throw e;};
 window.ClubAuth={current,getSession:async()=>current(),subscribe:fn=>{listeners.push(fn);return()=>listeners=listeners.filter(f=>f!==fn);},
 authorized:async(path,b)=>{const s=fixture[role],name=path.split('/').pop(),a=b||{};
 if(name==='bm_pinto_activities_home_200')return copy(s.home);
 if(name==='bm_pinto_activity_200'){
 const detail=copy(s.details[a.p_id]);if(!detail)fail();let rows=detail.parties;
 if(a.p_search)rows=rows.filter(p=>(p.label+' '+p.entries.map(e=>e.name).join(' ')+' '+p.people.map(e=>e.name).join(' ')).toLocaleLowerCase().includes(a.p_search.toLocaleLowerCase()));
 if(a.p_team)rows=rows.filter(p=>p.people.some(v=>v.team===a.p_team));
 if(a.p_state)rows=rows.filter(p=>({requests:p.requests.some(r=>r.status==='pending'),review:p.payments.some(x=>x.status==='review'),debt:p.balance.pending_cents>0,credit:p.balance.credit_cents>0})[a.p_state]);
 detail.total=rows.length;detail.parties=rows.slice(a.p_offset||0,(a.p_offset||0)+20);return detail;}
 if(name==='bm_pinto_activity_bill_200')return copy(s.bills[a.p_party_id]);
 if(name==='bm_pinto_activity_directory_200')return copy(fixture.directory.filter(p=>(p.label+' '+p.people.map(x=>x.name).join(' ')).toLocaleLowerCase().includes((a.p_search||'').toLocaleLowerCase())));
 fail();}};
 document.addEventListener('DOMContentLoaded',()=>{
 const bar=document.createElement('aside');bar.className='activity-hint';bar.setAttribute('aria-label','Vista previa con datos ficticios');const title=document.createElement('strong');title.textContent='VISTA PREVIA · ACTIVIDADES';const note=document.createElement('p');note.textContent='Datos ficticios. Elige un perfil para explorar las pantallas. Los cambios no se guardan.';bar.append(title,note);
 const buttons=document.createElement('div');buttons.className='activity-buttons';for(const [r,label]of [['family','Familia'],['coach','Entrenador'],['admin','Administración']]){const b=document.createElement('button');b.textContent=label;b.type='button';b.setAttribute('aria-pressed',String(r===role));b.addEventListener('click',()=>{role=r;for(const btn of buttons.children)btn.setAttribute('aria-pressed',String(btn===b));listeners.forEach(f=>f(current()));});buttons.append(b);}bar.append(buttons);document.querySelector('main').prepend(bar);
 const markPayment=()=>{const f=document.querySelector('#activityPayForm');f.elements.receipt.disabled=true;document.querySelector('#activityPaySubmit').disabled=true;};
 new MutationObserver(markPayment).observe(document.querySelector('#activityPayment'),{attributes:true,attributeFilter:['open']});
 document.addEventListener('click',e=>{if(e.target.closest('a'))e.preventDefault();},true);
 });
})();
