/* Datos públicos de campaña. Ningún dato personal se almacena en esta carga. */
((root,factory)=>{if(typeof module==='object'&&module.exports)module.exports=factory(require('./temporada-base.json'));else root.ClubCampaign=factory();})(typeof window==='object'?window:globalThis,(defaults)=>{
 'use strict';let pending=null;
 const clone=value=>JSON.parse(JSON.stringify(value));
 function season(year,rules){
  if(!Number.isInteger(year)||year<2000||year>2100||!rules||!Array.isArray(rules.categories)||rules.categories.length!==7||!Array.isArray(rules.paymentDates)||rules.paymentDates.length!==3)throw Error('La configuración de temporada no está disponible.');
  for(const category of rules.categories)if(typeof category.name!=='string'||typeof category.federated!=='boolean'||(category.birthOffset!==null&&!Number.isInteger(category.birthOffset))||!Array.isArray(category.installments)||category.installments.length!==3||category.installments.some(v=>!Number.isFinite(v)||v<0))throw Error('Revisa las cuotas de la temporada.');
  if(new Set(rules.categories.map(c=>c.name)).size!==7||rules.categories.at(-1).birthOffset!==null||rules.categories.slice(0,-1).some((c,i)=>c.birthOffset===null||c.birthOffset<0||(i>0&&c.birthOffset<=rules.categories[i-1].birthOffset)))throw Error('Revisa las categorías de la temporada.');
  for(const key of ['membershipFee','memberDiscount','siblingDiscount','laterDiscountCap','prorationDivisor','federationChildCents','federationSeniorCents'])if(!Number.isFinite(rules[key])||rules[key]<0)throw Error('Revisa los importes de la temporada.');
  if(rules.prorationDivisor<=0||rules.membershipFee<rules.laterDiscountCap||!rules.prorationShares||typeof rules.prorationShares!=='object'||Object.values(rules.prorationShares).some(v=>!Number.isFinite(v)||v<0||v>rules.prorationDivisor))throw Error('Revisa las reglas de prorrateo o descuentos.');
  const campaignDate=value=>{if(typeof value!=='string'||!/^\d{2}-\d{2}$/.test(value))throw Error('Revisa las fechas de pago.');const date=new Date(year+'-'+value+'T12:00:00Z');if(Number.isNaN(+date)||date.toISOString().slice(5,10)!==value)throw Error('Revisa las fechas de pago.');return year+'-'+value;};
  const paymentDates=rules.paymentDates.map(campaignDate);campaignDate(rules.prorationStart);
  if([1,2,3,4,5,6,12].some(month=>!Object.hasOwn(rules.prorationShares,month)))throw Error('Revisa los meses de prorrateo.');
  if(paymentDates.some((value,i)=>i>0&&value<=paymentDates[i-1]))throw Error('Revisa el orden de las fechas de pago.');
  return {...clone(rules),year,season:year+'/'+(year+1),privacyVersion:year+'-'+(year+1)+'-v3',singlePaymentCutoff:paymentDates[0],paymentDates,
   dates:paymentDates.map(value=>'antes del '+new Intl.DateTimeFormat('es-ES',{day:'numeric',month:'long',timeZone:'Europe/Madrid'}).format(new Date(value+'T12:00:00Z'))),
   categories:rules.categories.map(c=>({...clone(c),minBirth:c.birthOffset===null?0:year-c.birthOffset}))};
 }
 function validate(data){if(data?.version!==190||!Number.isInteger(data.membershipYear)||['registrationOpen','membershipOpen'].some(key=>Object.hasOwn(data,key)&&typeof data[key]!=='boolean'))throw Error('No se pudo consultar la campaña del club.');const years=data.configuredYears||[...new Set([data.registrationYear,data.membershipYear])];if(!Array.isArray(years)||!years.length||years.some(y=>!Number.isInteger(y)||y<2000||y>2100)||!years.includes(data.registrationYear)||!years.includes(data.membershipYear))throw Error('Revisa las temporadas disponibles.');return {years:[...new Set(years)].sort((a,b)=>b-a),panelSeasonFilters:data.panelSeasonFilters===true,registration:{...season(data.registrationYear,data.registrationRules),open:data.registrationOpen!==false,opensOn:data.registrationOpensOn||null},membership:{...season(data.membershipYear,data.membershipRules),open:data.membershipOpen!==false,opensOn:data.membershipOpensOn||null}};}
 const cacheKey='bm-pinto-public-campaign-v190';
 let revision=0;
 if(typeof window!=='undefined')window.addEventListener('club-campaigns-changed',()=>{
  revision++;
  pending=null;
  try{localStorage.removeItem(cacheKey);}catch{}
 });
 function recentCampaign(){
  try{
   if(window.performance.getEntriesByType?.('navigation')[0]?.type==='reload')return;
   const cached=JSON.parse(localStorage.getItem(cacheKey));
   if(!cached)return;
   const age=Date.now()-cached.at;
   if(age>=0 && age<30000)return validate(cached.data);
  }catch{} // Almacenamiento bloqueado, vacío o no válido.
 }
 async function load({reuse=false}={}){
  if(pending)return pending;
  if(reuse){
   const recent=recentCampaign();
   if(recent)return recent;
  }
  const startRevision=revision;
  const task=(async()=>{
   const response=await fetch('https://dfwnzfznhnkcqrdcydnx.supabase.co/rest/v1/rpc/bm_pinto_campaign_settings_190',{method:'POST',headers:{apikey:'sb_publishable_U3568BhgdgCt7ysDU5l1CA_1CenKkjU','Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(12000)});if(!response.ok)throw Error('No se pudo consultar la temporada. Recarga la página para reintentar.');
   const data=await response.json();
   const config=validate(data);
   if(startRevision===revision){
    try{localStorage.setItem(cacheKey,JSON.stringify({at:Date.now(),data}));}catch{}
   }
   return config;
  })();
  pending=task;
  try{return await task;}finally{if(pending===task)pending=null;}
 }
 function showLoadError(note,error,fallback){
  const offline=['TypeError','TimeoutError','AbortError'].includes(error?.name);
  note.textContent=offline?'No hemos podido conectar. Comprueba tu conexión e inténtalo de nuevo.':error?.message||fallback;
  note.classList.add('club-load-error');
  note.setAttribute('role','alert');
  if(!offline&&!/Recarga la página/.test(error?.message))return;
  const doc=note.ownerDocument,button=doc.createElement('button');
  button.type='button';
  button.textContent='Reintentar';
  button.onclick=()=>doc.defaultView.location.reload();
  note.append(button);
 }
 function linkPrivacy(doc,version){for(const link of doc.querySelectorAll('a[href]')){const url=new URL(link.href,doc.URL);if(url.origin===new URL(doc.URL).origin&&url.pathname.endsWith('/privacidad.html')){url.searchParams.set('version',version);link.href=url.href;}}}
 return {load,season,validate,linkPrivacy,showLoadError,...(defaults?{defaults:clone(defaults)}:{})};
});
