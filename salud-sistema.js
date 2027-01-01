(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const output = byId('healthReport'), status = byId('healthStatus'), button = byId('healthRefresh');
  const clock = new Intl.DateTimeFormat('es-ES', {day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Madrid'});
  const decimal = new Intl.NumberFormat('es-ES',{maximumFractionDigits:2});
  const mb = n => decimal.format(n/1e6)+' MB';
  const buckets = {
    'bm-pinto-privados':'Cuotas, socios y fotos', 'bm-pinto-lotes':'Lotes de pedidos',
    'bm-pinto-justificantes':'Justificantes de tienda', 'bm-pinto-actividades':'Actividades',
    'bm-pinto-plantillas-socios':'Plantillas de carnés'
  };
  const names = {'recordatorios-inscripcion':'Recordatorios de cuotas',
    'archivos-privados-244':'Traslado de archivos','carnes-socios-vitalicios':'Carnés vitalicios'};
  function el(tag,text,cls) {
    const n=document.createElement(tag);
    if(text!=null)n.textContent=text;
    if(cls)n.className=cls;
    return n;
  }
  function card(title) {
    const n=el('section',null,'health-card');
    n.append(el('h3',title));
    return n;
  }
  function line(title,detail,value,tone='') {
    const row=el('div',null,'health-row'),label=el('div');
    label.append(el('strong',title),el('small',detail));
    row.append(label,el('span',value,'health-chip '+tone));
    return row;
  }
  function maintenance(data,page,alerts){
    const m=data.maintenance, local=m?.local, now=Date.parse(data.checked);
    const panel=card('Mantenimiento preventivo');
    page.append(panel);
    if(!m){alerts.push('No se pudieron consultar los controles de mantenimiento.');return;}
    const hours=d=>d&&Number.isFinite(Date.parse(d))?(now-Date.parse(d))/3600000:Infinity;
    const when=d=>hours(d)===Infinity?'Sin registro':clock.format(new Date(d));
    function check(title,detail,problem,ok='Correcto'){
      if(problem)alerts.push(title+' · '+problem);
      panel.append(line(title,detail,problem?'Revisar':ok,problem?'yellow':'green'));
    }
    const age=hours(local?.checked_at),weeklyLimit=7*24+12;
    check('Control automático',when(local?.checked_at),!local?'Falta recibir el primer control del ordenador.':age>weeklyLimit?'Más de 7 días y 12 horas sin informe. Comprueba el ordenador y Codex.':'');
    if(local){
      check('Copia de D:',when(local.snapshot_at),!local.backup_ok?'La última copia falta o no supera la verificación.':
        hours(local.snapshot_at)>weeklyLimit?'La última copia supera las 7 días y 12 horas.':m.latest&&local.migration_version!==m.latest?'Hay cambios posteriores a la copia.':'','Verificada');
      check('Doble restauración local',when(local.restored_at),hours(local.restored_at)>weeklyLimit?'Falta una restauración reciente.':'');
      check('Modelo de datos','Se actualiza al cambiar la estructura.',!local.diagram_ok?'No se pudo actualizar el diagrama.':'');
      check('Prueba de carga',when(local.load_at)+(local.p95_ms!=null?' · 95 % en '+decimal.format(local.p95_ms/1000)+' s o menos':''),
        local.load_ok===false?'No se completó el ensayo. Revisa Docker.':!local.load_ok||hours(local.load_at)>35*24?'Sin ensayo válido en los últimos 35 días.':
        local.p95_ms>2000?'El tiempo de respuesta superó los 2 segundos.':'');
    }
    const audit=card('Integridad y permisos');
    page.append(audit);
    for(const [key,title,detail] of [
      ['security','Protección de tablas','Protección por filas y permisos directos'],
      ['constraints','Restricciones pendientes','Claves externas y reglas de validación'],
      ['duplicates','Jugadores duplicados','Mismo jugador en el mismo equipo'],
      ['dorsals','Dorsales pendientes','Jugadores activos sin un dorsal único'],
      ['teams','Equipos sin entrenador','Sin entrenador activo con acceso'],
      ['undated','Archivos sin temporada','Revisa su asignación antes de archivar'],
      ['archive','Temporadas por archivar','La retirada de archivos requiere confirmación manual']
    ]){
      if(!Number.isInteger(m[key])||m[key]>0)alerts.push(title+' · '+(m[key]??'Sin comprobar'));
      audit.append(line(title,detail,m[key]===0?'Correcto':String(m[key]??'Sin datos'),m[key]===0?'green':key==='security'?'red':'yellow'));
    }
    if(m.unstaffed?.length)audit.append(el('small',m.unstaffed.join(' · ')));
  }
  function draw(data) {
    const alerts=[], page=document.createDocumentFragment(), metrics=el('div',null,'health-grid');
    function capacity(title,used,limit,shared) {
      const percent=used*100/limit;
      const threshold=[95,85,70].find(x=>percent>=x);
      const tone=threshold>=95?'red':threshold>=85?'orange':threshold?'yellow':'green';
      if(threshold)alerts.push(title+' alcanza el umbral del '+threshold+' %.');
      const box=card(title),bar=el('progress',null,tone);
      bar.max=limit;bar.value=Math.min(used,limit);bar.setAttribute('aria-label',title);
      box.append(line(mb(used),shared?'De 1 GB compartido':'De 500 MB por proyecto',decimal.format(percent)+' %',tone),
        bar,el('small',shared?'Uso de esta app. Otros proyectos también consumen la cuota de la organización.':
        'Margen estimado de '+mb(Math.max(0,limit-used))+'.'));
      metrics.append(box);
    }
    const sum=key=>data.files.reduce((n,f)=>n+Number(f[key]),0);
    capacity('Base de datos',data.database,500e6,false);
    capacity('Archivos en Storage',sum('bytes'),1e9,true);
    page.append(metrics,el('small','Referencia del plan gratuito · Avisos al 70 %, 85 % y 95 %.'));
    page.append(line('Archivo de temporadas','Fuera de Storage · Verifica cada copia en Temporadas',sum('archived')+' archivados'));
    if(sum('processing'))alerts.push('Hay una retirada sin completar. Revisa el archivo de temporadas.');
    if(sum('unknown_size'))alerts.push('Algunos archivos aún no indican su tamaño.');
    const q=data.queue, queue=card('Traslado de archivos');
    if(q.repeated)alerts.push('Hay archivos con tres o más intentos. Revisa si siguen pendientes en la próxima actualización.');
    else if(q.retry)alerts.push('Hay archivos que no se trasladaron en el primer intento. Se reintentan automáticamente.');
    if(q.late)alerts.push('Hay archivos con más de cinco minutos de retraso.');
    const stats=el('div',null,'health-stats');
    for(const [label,value] of [['Pendientes',q.total],['Listos para procesar',q.due],['En reintento',q.retry],['Con 3 o más intentos',q.repeated]]){
      const metric=el('div');
      metric.append(el('b',value),el('small',label));stats.append(metric);
    }
    queue.append(stats,el('small',!q.total?'No hay archivos en espera.':q.next?
      'Próximo reintento previsto el '+clock.format(new Date(q.next))+'. Un intento puede estar en curso.':'La cola se comprueba cada minuto.'));
    page.append(queue);
    const jobs=card('Tareas automáticas');
    if(!data.jobs?.length)alerts.push('No se pudo consultar la programación de tareas.');
    for(const j of data.jobs||[]){
      const label=j.active==null?'Sin configurar':!j.active?'Pausada':j.stale?'Retrasada':
        j.status==='succeeded'?'Correcta':j.status==='failed'?'Fallida':!j.last?'Sin historial':'En curso';
      const ok=label==='Correcta'||label==='En curso';
      if(!ok)alerts.push(names[j.name]+' · '+label.toLowerCase()+'.');
      jobs.append(line(names[j.name],j.last?'Último inicio · '+clock.format(new Date(j.last)):'Sin ejecuciones registradas',
        label,ok?'green':label==='Fallida'?'red':'yellow'));
    }
    jobs.append(el('small','Horas de Madrid. El estado indica si se ejecutó la tarea programada. La entrega de correos se comprueba aparte.'));
    page.append(jobs);
    const files=card('Revisión de archivos');
    for(const f of data.files){
      const title=buckets[f.bucket]||'Otros archivos';
      if(f.missing)alerts.push(title+' · Referencias sin archivo en Storage ('+f.missing+').');
      if(f.unlinked)alerts.push(title+' · Archivos sin vínculo detectado ('+f.unlinked+').');
      files.append(line(title,mb(f.bytes)+' · '+f.objects+' archivo'+(f.objects===1?'':''),
        f.missing||f.unlinked?'Revisar':buckets[f.bucket]?'Sin incidencias':'Sin comprobar',
        f.missing||f.unlinked?'yellow':''));
    }
    files.append(el('small','Se revisan los vínculos de archivos subidos hace más de 24 horas. Un archivo sin vínculo puede seguir en uso. No se elimina nada.'));
    page.append(files);
    maintenance(data,page,alerts);
    const banner=el('div',null,'health-banner '+(alerts.length?'yellow':'green'));
    banner.append(el('strong',alerts.length?'Requiere revisión':'Sin incidencias detectadas'));
    if(alerts.length){
      const list=el('ul');
      for(const a of alerts)list.append(el('li',a));
      banner.append(list);
    }
    output.replaceChildren(banner,page);
    status.textContent='Actualizado el '+clock.format(new Date(data.checked));
  }
  let revision=0;
  function clear(){
    revision++;output.replaceChildren();status.textContent='';button.disabled=false;
  }
  async function refresh(){
    if(byId('tabHealth').hidden||byId('healthPane').hidden||button.disabled)return;
    const id=++revision;
    button.disabled=true;status.textContent='Consultando el estado del sistema…';
    try {
      const data=await window.ClubAuth.authorized('/rest/v1/rpc/bm_pinto_system_health_246',{});
      if(revision===id)draw(data);
    } catch(error) {
      if(revision!==id)return;
      output.replaceChildren();
      status.textContent=error.code==='42501'?'Acceso exclusivo para administradores.':'No se pudo consultar el estado. Pulsa Actualizar para reintentarlo.';
    } finally { if(revision===id)button.disabled=false; }
  }
  button.addEventListener('click',refresh);
  window.ClubHealth={refresh,clear};
})();
