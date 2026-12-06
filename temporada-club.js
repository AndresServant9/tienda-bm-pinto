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
 function validate(data){if(data?.version!==190||!Number.isInteger(data.membershipYear))throw Error('No se pudo consultar la campaña del club.');return {registration:season(data.registrationYear,data.registrationRules),membership:season(data.membershipYear,data.membershipRules)};}
 async function load(){if(pending)return pending;const task=(async()=>{const response=await fetch('https://dfwnzfznhnkcqrdcydnx.supabase.co/rest/v1/rpc/bm_pinto_campaign_settings_190',{method:'POST',headers:{apikey:'sb_publishable_U3568BhgdgCt7ysDU5l1CA_1CenKkjU','Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(12000)});if(!response.ok)throw Error('No se pudo consultar la temporada. Recarga la página para reintentar.');return validate(await response.json());})();pending=task;try{return await task;}finally{if(pending===task)pending=null;}}
 return {load,season,validate,...(defaults?{defaults:clone(defaults)}:{})};
});
