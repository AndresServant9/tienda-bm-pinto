(() => {
 'use strict';
 const PREFIX='bm-pinto-public-calendar-199:',MAX_AGE=7*24*60*60*1000,memory=new Map();
 const text=(value,max=700)=>typeof value==='string'?value.slice(0,max):null;
 const validDay=value=>typeof value==='string'&&/^\d{4}-\d\d-\d\d$/.test(value)&&value>='2026-07-01'&&value<='2027-06-30'&&new Date(value+'T12:00:00Z').toISOString().slice(0,10)===value;
 function clean(data,team){
  if(data?.team!==Number(team)||data.season!=='2026/2027'||!Number.isFinite(Date.parse(data.checked_at))||!Array.isArray(data.events)||data.events.length>500)throw Error('Calendario no válido');
  const events=data.events.map(e=>{
   if(!e||!validDay(e.date)||!['pending','finished','postponed','cancelled'].includes(e.status)||typeof e.id!=='string'||typeof e.home!=='string'||typeof e.away!=='string'||(e.time!==null&&e.time!==undefined&&!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(e.time)))throw Error('Partido no válido');
   const row={id:text(e.id),date:e.date,time:e.time||null,status:e.status,home:text(e.home),away:text(e.away)};
   for(const name of ['competition','round','location','phase','group','league','official_url'])row[name]=text(e[name],name==='official_url'?2000:700);
   return row;
  });
  const phases=Array.isArray(data.phases)?data.phases.slice(0,30).map(p=>({name:text(p.name)||'',published:p.published===true,groups:Array.isArray(p.groups)?p.groups.filter(g=>typeof g==='string').slice(0,30).map(g=>g.slice(0,200)):[]})):[];
  // Lista cerrada: nunca se guardan planes del entrenador, cuentas o convocados.
  return {team:Number(team),season:'2026/2027',checked_at:new Date(data.checked_at).toISOString(),events,phases,source:text(data.source,2000),phase_note:text(data.phase_note,1000),location_note:text(data.location_note,1000)};
 }
 function usable(data){const age=Date.now()-Date.parse(data.checked_at);return age>=-300000&&age<=MAX_AGE;}
 const key=team=>PREFIX+'2026-2027:'+Number(team);
 function read(team){
  let data=memory.get(Number(team));
  try{const raw=localStorage.getItem(key(team));if(raw&&raw.length<=1000000){const saved=clean(JSON.parse(raw),team);if(usable(saved)&&(!data||Date.parse(saved.checked_at)>Date.parse(data.checked_at)))data=saved;}}catch{}
  if(data&&usable(data)){memory.set(Number(team),data);return clean(data,team);}
  memory.delete(Number(team));return null;
 }
 function remember(team,value){
  const data=clean(value,team);if(!usable(data))return data;
  const old=read(team);if(old&&Date.parse(old.checked_at)>Date.parse(data.checked_at))return old;
  memory.set(Number(team),data);
  try{localStorage.setItem(key(team),JSON.stringify(data));}catch{}
  return clean(data,team);
 }
 window.ClubPublicCalendar={clean,read,remember};
})();
