(()=>{
 const labels=['Gol','Fallo','Asistencia','Recuperación','Pérdida','7 m a favor','7 m en contra','Exclusión','Parada','Gol rival'];
 let teamKey,modal,version=0;
 function reset(){version++;modal?.remove();modal=null;teamKey=null}
 window.addEventListener('coach:clear',reset);
 window.addEventListener('coach:leave-team',e=>{if(!e.defaultPrevented)reset()});
 window.addEventListener('coach:select-team',e=>{if(!e.defaultPrevented){reset();teamKey=e.detail.team.key}});
 function el(parent,tag,text){
  const n=document.createElement(tag);n.textContent=text??'';parent.append(n);return n
 }
 function button(parent,text,fn,active=false){
  const b=el(parent,'button',text);b.type='button';b.onclick=fn;
  if(active)b.className='chosen';return b
 }
 const rpc=(name,args)=>window.ClubAuth.authorized('/rest/v1/rpc/bm_pinto_'+name+'_210',args);
 async function history(){
  const token=++version,key=teamKey;
  modal?.remove();
  const box=modal=el(document.body,'dialog');box.className='bmStats';box.setAttribute('aria-label','Histórico de estadísticas');
  box.onclose=()=>box.remove();box.showModal();
  const top=el(box,'header');button(top,'Cerrar',()=>box.close());el(top,'h2','Histórico de estadísticas');
  const body=el(box,'section');
  async function load(year){
   body.replaceChildren();el(body,'p','Consultando temporada…');
   let data;
   try{data=await rpc('stats',{p_team:key,p_season:year})}
   catch{body.replaceChildren();el(body,'p','No se ha podido consultar el histórico.');button(body,'Reintentar',()=>load(year));return}
   if(token!==version||!box.open)return;
   body.replaceChildren();
   function filter(title,options,fn){
    const select=el(el(body,'label',title),'select');
    for(const [v,l] of options)el(select,'option',l).value=v;
    select.onchange=()=>fn(select.value);return select
   }
   filter('Temporada',data.seasons.map(y=>[y,y+'/'+(y+1)]),v=>load(+v)).value=year||data.current;
   if(!data.matches.length){el(body,'p','Todavía no hay partidos guardados en esta temporada.');return}
   const teams=new Map(data.matches.map(m=>[String(m.fid),m.team||String(m.fid)]));
   const squad=filter('Equipo',[['','Todos'],...teams],refresh);
   const person=filter('Jugador',[['','Toda la plantilla']],draw);
   const panel=el(body,'div');
   function visible(){return data.matches.filter(m=>!squad.value||String(m.fid)===squad.value)}
   function refresh(){
    person.length=1;
    const people=new Map();
    for(const m of visible())for(const p of m.players)if(!people.has(p.key))people.set(p.key,p.name+(p.dorsal!=null?' · #'+p.dorsal:''));
    for(const [k,n] of [...people].sort((a,b)=>a[1].localeCompare(b[1],'es')))el(person,'option',n).value=k;
    person.value='';draw()
   }
   function draw(){
    const k=person.value,rows=visible().filter(m=>!k||m.players.some(p=>p.key===k));
    panel.replaceChildren();
    const total=Array(10).fill(0),list=document.createElement('div');
    let minutes=0;
    for(const m of rows){
     const score=[0,0],a=Array(10).fill(0);
     for(const [who,i] of m.state.events){
      if(i===0)score[0]++;if(i===9)score[1]++;
      if(!k||k===who){a[i]++;total[i]++}
     }
     const mins=k?m.state.minutes[k]||0:Object.values(m.state.minutes).reduce((x,y)=>x+y,0);
     minutes+=mins;
     const item=el(list,'details');
     el(item,'summary',m.date.split('-').reverse().join('/')+' · '+m.title+' · Pinto '+score.join(' – ')+' Rival'+(m.mine?'':' · Compartido'));
     el(item,'p',mins+' min · '+labels.map((l,i)=>l+' '+a[i]).join(' · '))
    }
    el(panel,'h3',rows.length+(k?' convocatorias':' partidos')+' · '+minutes+' min acumulados');
    const grid=el(panel,'div');grid.className='grid';
    labels.forEach((l,i)=>{const tile=el(grid,'div',l);el(tile,'strong',total[i])});
    const pct=(x,y)=>x+y?Math.round(100*x/(x+y))+'%':'—';
    el(panel,'p','Acierto '+pct(total[0],total[1])+' · Paradas '+pct(total[8],total[9]));
    el(panel,'h3','Detalle por partido');panel.append(list)
   }
   refresh()
  }
  await load(null)
 }
 const section=document.getElementById('coachMatchesSection');
 if(section){
  const access=document.createElement('div');access.className='coach-surface';section.before(access);access.hidden=true;
  button(access,'Histórico de estadísticas',history);
  new MutationObserver(()=>access.hidden=section.hidden).observe(section,{attributes:true,attributeFilter:['hidden']})
 }

 async function start(match,team,demo,device){
  const token=++version, key=teamKey;
  modal?.remove();
  const box=modal=el(document.body,'dialog');box.className='bmStats';
  box.setAttribute('aria-label','Estadísticas del partido');
  box.onclose=()=>{box.remove();device?.close()};box.showModal();
  const status=el(box,'p','Cargando plantilla…');button(box,'Cerrar',()=>box.close());
  try{
   const players=demo||[];
   if(!demo){
    for(;;){
     const page=await window.ClubAuth.authorized('/rest/v1/rpc/bm_pinto_coach_roster_182',{p_team_key:key,p_offset:players.length,p_limit:50});
     if(token!==version||!box.open)return;
     players.push(...page.players);
     if(players.length>=page.total)break;
     if(!page.players.length)throw Error()
    }
   }
   if(!players.length){status.textContent='No hay jugadores en esta plantilla.';return}
   const id=JSON.stringify(['bmStats1',demo?'demo':window.ClubAuth.current().user.id,key,team.id,match.id]);
   let state={roles:{},minutes:{},events:[],period:1},warning='';
   let revision=0,dirty=false,saving=false,season,notice='';
   if(!demo){
    const data=await rpc('stats',{p_team:key,p_federation:Number(team.id),p_fixture:String(match.id)});
    if(token!==version||!box.open)return;
    const remote=data.matches[0];season=data.current;
    revision=remote?.revision||0;
    if(remote)state=remote.state;
    notice=remote?'Partido recuperado de Supabase.':'Sin guardar en Supabase.';
   }
   try{
    const local=device?{state:device.state,dirty:true}:JSON.parse(sessionStorage.getItem(id));
    if(local&&(!revision||local.revision===revision)&&(local.dirty||local.roles)){
     state=local.state||local;dirty=true
    }else if(local?.dirty)warning='Hay un borrador anterior en esta pestaña. Se muestra la última versión de Supabase.'
   }catch{warning='Sin almacenamiento local.'}
   function cache(){
    if(device){device.save(state);return}
    try{sessionStorage.setItem(id,JSON.stringify({revision,dirty,state}))}catch{warning='Sin copia local.'}
   }
   async function upload(){
    if(saving||token!==version)return;
    saving=true;notice='Guardando…';render();
    const snapshot=JSON.stringify(state);
    try{
     const rev=await rpc('save_stats',{p_team:key,p_federation:Number(team.id),p_fixture:String(match.id),p_season:season,
      p_day:match.date,p_title:match.home+' · '+match.away,p_revision:revision,p_state:JSON.parse(snapshot)});
     if(token!==version)return;
     if(!rev)notice='Otra sesión guardó cambios. Exporta tu resumen y vuelve a abrir el partido.';
     else{revision=rev;dirty=snapshot!==JSON.stringify(state);notice='Guardado en Supabase.';cache()}
    }catch{notice='No se pudo guardar. Revisa la conexión y la plantilla y vuelve a intentarlo.'}
    finally{saving=false;if(token===version&&box.open)render()}
   }
   const byKey=new Map(players.map(p=>[p.key,p]));
   if(Object.keys(state.roles).some(k=>!byKey.has(k))){status.textContent='La plantilla ha cambiado. No se puede retomar este borrador.';return}
   let tab=Object.keys(state.roles).length?1:0,selected,keeper;
   const name=p=>(p.dorsal!=null?'#'+p.dorsal+' · ':'')+p.name;
   function save(){
    dirty=true;notice='';cache();
    render()
   }
   function render(){
    const roster=players.filter(p=>state.roles[p.key]),gks=roster.filter(p=>state.roles[p.key]===2);
    if(!roster.includes(selected))selected=roster.find(p=>!gks.includes(p))||roster[0];
    if(!gks.includes(keeper))keeper=gks[0];
    const counts=Array.from({length:3},()=>Array(10).fill(0)),stats=new Map(roster.map(p=>[p.key,Array(10).fill(0)]));
    for(const [k,a,t] of state.events){counts[0][a]++;counts[t][a]++;stats.get(k)[a]++}
    const score=c=>c[0]+' – '+c[9];
    const y=box.scrollTop;box.replaceChildren();
    const top=el(box,'header');button(top,'Cerrar',()=>box.close());
    el(top,'small',device?'BM PINTO STATS · TABLET':demo?'BM PINTO   /   DEMOSTRACIÓN':'BM PINTO   /   ENTRENADORES');
    el(top,'h2',match.home+' · '+match.away);
    el(top,'div','Pinto   '+score(counts[0])+'   Rival').className='score';
    el(top,'small','1.ª parte   '+score(counts[1])+'     |     2.ª parte   '+score(counts[2]));
    const nav=el(box,'nav');
    ['Convocatoria','En juego','Resumen'].forEach((l,i)=>button(nav,l,()=>{tab=i;render();box.scrollTop=0},i===tab).disabled=i>0&&!roster.length);
    if(!demo)button(box,'Guardar partido',upload,true).disabled=saving||!roster.length||(!dirty&&revision>0);
    if(device)el(box,'p',device.status()).id='localStatus';else el(box,'p',[warning,notice,dirty?'Cambios pendientes de guardar.':''].filter(Boolean).join(' ')).setAttribute('role','status');
    if(tab===0){
     el(box,'h3',roster.length+' convocados');
     button(box,'Convocar a todos',()=>{players.forEach(p=>state.roles[p.key] ||= 1);save()});
     for(const p of players){
      const row=el(box,'label',name(p)),s=el(row,'select');
      ['Fuera','Campo','Portería'].forEach(l=>el(s,'option',l));
      s.selectedIndex=state.roles[p.key]||0;
      s.disabled=state.events.some(e=>e[0]===p.key);if(s.disabled)s.title='Deshaz sus acciones antes de cambiar el puesto';
      s.onchange=()=>{if(s.selectedIndex)state.roles[p.key]=s.selectedIndex;else {delete state.roles[p.key];delete state.minutes[p.key]};save()}
     }
     button(box,'Ir al partido',()=>{tab=1;save();box.scrollTop=0},true).disabled=!roster.length
    }else if(tab===1){
     const bar=el(box,'div');
     for(const i of [1,2])button(bar,i+'.ª parte',()=>{state.period=i;save()},state.period===i);
     const last=state.events.at(-1);
     button(bar,'Deshacer',()=>{state.events.pop();save()}).disabled=!last;
     el(box,'p',last?'Última acción · '+labels[last[1]]+' · '+name(byKey.get(last[0])):'Elige jugador y acción.');
     const court=el(box,'div');court.className='court';const grid=el(el(court,'div'),'div'),right=el(court,'div');grid.className='grid';
     for(const p of roster)button(grid,name(p),()=>{selected=p;render()},selected===p);
     function actions(p,indices){
      const group=el(right,'div');group.className='grid';
      for(const i of indices)button(group,labels[i]+' · '+stats.get(p.key)[i],()=>{state.events.push([p.key,i,state.period]);save()},i===0||i===8)
     }
     el(right,'h3',name(selected));actions(selected,[0,1,2,3,4,5,6,7]);
     el(right,'h3','Portería');
     for(const p of gks)button(right,name(p),()=>{keeper=p;render()},keeper===p);
     if(keeper)actions(keeper,[8,9]);else el(right,'p','Asigna portería en Convocatoria para anotar paradas y goles rivales.')
    }else{
     const lines=[match.home+' · '+match.away,'Pinto '+score(counts[0])+' Rival','Parciales '+counts.slice(1).map(score).join(' / ')];
     const pct=(a,b)=>a+b?Math.round(100*a/(a+b))+'%':'—';
     const c=counts[0];
     lines.push('Acierto '+pct(c[0],c[1])+' · Paradas '+pct(c[8],c[9]));
     el(box,'h3',lines[3]);el(box,'p','MVP por 50 minutos. Introduce los minutos de juego para entrar en la clasificación.');
     const ranking=[];
     for(const p of roster){
      const a=stats.get(p.key),[g,f,h,r,l,u,v,x,s,b]=a,m=state.minutes[p.key]||0;
      const base=gks.includes(p)?3*s+2*h-b+5*(s>=3&&s>=.6*(s+b)):3*g+2*h+r+2*u-f-l-2*v-2*x+5*(g+f>=3&&g>=.6*(g+f));
      if(m)ranking.push([name(p),base*50/m]);
      const row=el(box,'label',name(p)+' · min'),input=el(row,'input');
      input.type='number';input.min=0;input.max=120;input.value=m;
      input.onchange=()=>{if(input.checkValidity()){state.minutes[p.key]=Number(input.value);save()}else input.reportValidity()};
      const detail=a.map((n,i)=>n?labels[i]+' '+n:'').filter(Boolean).join(' · ')||'Sin acciones';
      el(box,'p',detail);lines.push(name(p)+' ('+m+' min) '+detail)
     }
     ranking.sort((a,b)=>b[1]-a[1]);
     el(box,'h3','Clasificación MVP');lines.push('MVP por 50 min');
     for(const [n,v] of ranking){const line=n+' · '+v.toFixed(1);lines.push(line);el(box,'p',line)}
     button(box,device?'Descargar resumen TXT sin cifrar':'Exportar resumen',()=>{
      const a=el(box,'a');a.download='BM-Pinto-'+match.date+'.txt';a.href=URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/plain;charset=utf-8'}));a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
     },true)
    }
    box.scrollTop=y
   }
   render()
  }catch{status.textContent='No se pudieron cargar la plantilla o las estadísticas. Vuelve a entrar en el equipo.'}
 }
 window.BMStats={teamHistory:k=>{teamKey=k;return history()},tablet:(m,d)=>start(m,m,m.players,d),attach:(card,e,t)=>button(card,'Estadísticas',()=>start(e,t)),demo:()=>start({id:1,date:'demo',home:'BM Pinto',away:'Equipo visitante'},{id:1},['Alex','Dani','Cris','Noa','Sol','Andrea','Martín','Lucía'].map((name,i)=>({name,key:'p'+i,dorsal:i+1})))}
})();
