(()=>{
 'use strict';
 const host=document.getElementById('archivoClub'),saved=new WeakMap();
 let states=new Map(),seq=0;
 function el(tag,text){const n=document.createElement(tag);if(text)n.textContent=text;return n}
 function display(b,k){
  const state=states.get(k);
  if(!state){
   if(saved.has(b)){const [text,disabled]=saved.get(b);saved.delete(b);b.textContent=text;b.disabled=disabled}
   return;
  }
  if(!saved.has(b))saved.set(b,[b.textContent,b.disabled]);
  const msg=state==='archivado'?'Archivado en el club':'En proceso de archivo';
  if(b.textContent!==msg)b.textContent=msg;
  b.disabled=true;
 }
 window.marcarArchivo=(b,t,id)=>{b.dataset.archivo=t+'|'+id;display(b,b.dataset.archivo);return b};
 const selector='button[data-archivo],button[data-cloud-receipt],button[data-cloud-archive]';
 function refresh(root=document){
  for(const b of root.matches?.(selector)?[root]:root.querySelectorAll(selector)){
   display(b,b.dataset.archivo||(b.dataset.cloudReceipt?'Tienda|'+b.dataset.cloudReceipt:'Pedidos|'+b.dataset.cloudArchive))
  }
 }
 new MutationObserver(list=>{for(const r of list)for(const n of r.addedNodes)if(n.nodeType===1)refresh(n)}).observe(document.documentElement,{childList:true,subtree:true});
 const season=y=>y+'/'+(y+1);
 async function init(){
  const rev=++seq;states.clear();refresh();
  if(host){host.hidden=true;host.replaceChildren()}
  const session=await ClubAuth.getSession();
  if(!session||rev!==seq)return;
  try{
   const data=await ClubAuth.authorized('/rest/v1/rpc/bm_pinto_archivo_estados_247',{});
   if(rev!==seq)return;
   states=new Map(data.map(([kind,id,status])=>[kind+'|'+id,status]));refresh()
  }catch{}
  if(!host||!await ClubAuth.isAdmin()||rev!==seq)return;
  host.hidden=false;
  const details=el('details'),msg=el('p'),body=el('div');
  msg.setAttribute('role','status');
  details.append(el('summary','Archivo de temporadas'),el('p','Cierra una temporada desde el 1 de octubre. Prepara la copia en el ordenador del club y verifica el lote antes de autorizar su retirada.'),msg,body);
  host.append(details);
  function button(text,method){
   const b=el('button',text);b.type='button';b.className='secondary';b.onclick=method;return b
  }
  async function run(accion='listar',datos={}){
   if(rev!==seq||body.inert)return;
   msg.textContent='Comprobando documentos…';body.inert=true;
   try{
    const data=await ClubAuth.authorized('/rest/v1/rpc/bm_pinto_archivo_panel_247',{accion,datos});
    if(rev!==seq)return;
    render(data);
    msg.textContent=({listar:'Solo administración',asignar:'Temporada asignada.',cerrar:'Cierre documental registrado. Prepara el lote en el ordenador del club.',confirmar:'Retirada autorizada durante 30 minutos. El equipo del club debe ejecutarla por separado.',revocar:'Autorización revocada.'})[accion]
   }catch{body.replaceChildren(button('Reintentar',()=>run()));msg.textContent='No se ha podido confirmar la operación. Actualiza y comprueba el estado antes de continuar.'}
   finally{body.inert=false}
  }
  function render(d){
   body.replaceChildren(button('Actualizar archivo',()=>run()));
   body.append(el('p',d.pendientes+' sin temporada. Solo se pueden asignar documentos conciliados. Las fotografías y plantillas quedan fuera.'));
   for(const u of d.asignables){
    const row=el('div'),select=el('select');select.setAttribute('aria-label','Temporada de '+u.etiqueta);
    select.add(new Option('Selecciona temporada',''));
    for(let i=d.limite-1;i>=2017;i--)select.add(new Option(season(i),i));
    row.append(el('strong',u.tipo+' · '+u.etiqueta),select,button('Asignar',()=>{
     const inicio=Number(select.value);if(inicio&&confirm('¿Asignar '+u.etiqueta+' a '+season(inicio)+'?'))run('asignar',{inicio,tipo:u.tipo,referencia:u.referencia})}));
    body.append(row)
   }
   for(const t of d.temporadas){
    const row=el('div'),inicio=t.inicio;
    row.append(el('strong',season(inicio)),el('span',t.total+' documentos · '+t.pendientes+' pendientes'));
    if(!t.permitida||t.cerrada)row.append(el('span',t.cerrada?'Cierre registrado':'Temporada protegida'));
    else row.append(button('Registrar cierre',()=>{if(confirm('¿Está cerrada la temporada '+season(inicio)+'? Este paso no retira archivos.'))run('cerrar',{inicio})}));
    body.append(row)
   }
   for(const b of d.lotes){
    const row=el('article'),sello=b.sello;
    row.append(el('h3',season(b.inicio)+' · '+b.total+' documentos'),el('code',sello));
    const list=el('ul');
    for(const f of b.documentos)list.append(el('li',f.tipo+' · '+f.ref+' · '+(f.bytes/1024).toFixed(1)+' KB · '+f.estado));
    row.append(list);body.append(row);
    if(b.archivados+b.restaurados===b.total)continue;
    if(b.autorizado){row.append(el('p','Autorización vigente durante 30 minutos desde la confirmación.'),button('Revocar autorización',()=>run('revocar',{sello})));continue}
    const phrase='RETIRAR '+b.total+' '+sello.slice(0,8),label=el('label','Para autorizar el lote escribe '+phrase),input=el('input');
    input.autocomplete='off';label.append(input);
    const approve=button('Autorizar retirada',()=>{
     if(input.value===phrase&&confirm('¿Autorizas la retirada de este lote de '+season(b.inicio)+'? Tras ejecutarla, los documentos solo estarán disponibles en el club.'))run('confirmar',{sello,texto:input.value})
    });
    approve.disabled=true;input.oninput=()=>{approve.disabled=input.value!==phrase};
    row.append(label,approve)
   }
  }
  details.ontoggle=()=>{if(details.open)run()};
 }
 window.addEventListener('DOMContentLoaded',()=>{if(window.ClubAuth){ClubAuth.subscribe(init);init()}});
})();
