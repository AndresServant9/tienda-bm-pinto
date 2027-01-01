(() => {
  'use strict';
  const auth = window.ClubAuth;

  // Marca únicamente navegación interna; no depende del referrer ni guarda URLs privadas.
  (()=>{
    const stateKey='clubNavigation217',sessionKey='club.navigation.session217',pendingKey='club.navigation.pending217';let session;
    try{session=sessionStorage.getItem(sessionKey);if(!session){session=crypto.randomUUID();sessionStorage.setItem(sessionKey,session);}}catch{session=String(Math.random());}
    const canonical=path=>path.replace(/[.]html$/,'').replace(/[/]index$/,'/')||'/';
    const own=()=>history.state?.[stateKey]?.session===session;
    const mark=back=>{try{history.replaceState({...history.state,[stateKey]:{session,back}},'');}catch{}};
    let pending;try{pending=JSON.parse(sessionStorage.getItem(pendingKey)||'null');sessionStorage.removeItem(pendingKey);}catch{}
    if(!own())mark(Boolean(pending&&pending.path===canonical(location.pathname)&&Date.now()-pending.at<30000&&history.length>1));
    const header=document.querySelector('header');if(!header)return;
    const returnLinks=[...document.querySelectorAll('a[href]')].filter(a=>/^←?\s*Volver (al listado|a Gestión del club|a Mi club|a la tienda|al catálogo)$/i.test(a.textContent.trim()));
    for(const a of returnLinks)a.classList.add('club-back-link');
    for(const a of document.querySelectorAll('a[href]'))if(/^←?\s*Volver\b/i.test(a.textContent.trim()))a.classList.add('club-back-link');
    const old=returnLinks.find(a=>!a.closest('dialog,#myOrders')&&(!a.closest('[hidden]')||a.hasAttribute('data-guest-store')));
    const back=old||document.createElement('a');back.classList.add('club-back-link');back.removeAttribute('data-guest-store');back.removeAttribute('hidden');if(!old)back.href='/';
    const previousParent=back.parentElement;back.replaceChildren();const arrow=document.createElement('span'),label=document.createElement('span');arrow.textContent='←';arrow.setAttribute('aria-hidden','true');label.textContent='Volver';back.append(arrow,label);back.setAttribute('aria-label','Volver a la pantalla anterior');
    const nav=document.createElement('nav');nav.className='club-back-nav';nav.setAttribute('aria-label','Volver');nav.append(back);header.after(nav);if(previousParent?.tagName==='P'&&!previousParent.textContent.trim()&&!previousParent.children.length)previousParent.remove();
    function update(){const canBack=own()&&history.state[stateKey].back&&history.length>1;nav.hidden=!old&&!canBack&&(location.pathname==='/'||location.pathname==='/index.html')&&!location.hash;}
    back.addEventListener('click',event=>{if(event.button||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
      // La ficha conserva el enlace de retorno con su búsqueda y página.
      if(back.id==='backToPlayers'&&new URL(back.href).searchParams.has('lista'))return;
      if(own()&&history.state[stateKey].back&&history.length>1){event.preventDefault();history.back();}
    });
    document.addEventListener('click',event=>{if(event.defaultPrevented||event.button||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;const a=event.target.closest?.('a[href]');if(!a||a===back||a.hasAttribute('download')||a.target&&a.target!=='_self')return;let url;try{url=new URL(a.href);}catch{return;}if(url.origin!==location.origin||url.href===location.href)return;try{sessionStorage.setItem(pendingKey,JSON.stringify({path:canonical(url.pathname),at:Date.now()}));}catch{}});
    window.addEventListener('hashchange',()=>{if(!own())mark(history.length>1);update();});window.addEventListener('popstate',update);window.addEventListener('pageshow',update);update();
  })();
  const restrictedStorefront = false;
  const host = document.querySelector('header')?.parentElement || document.querySelector('main') || document.body;
  const bar = document.createElement('div'); bar.className = 'club-account-bar';
  bar.innerHTML = `<a href="/#mis-pedidos" data-public-orders>Mis pedidos</a><button type="button" class="club-primary" data-login>Iniciar sesión</button>
    <button type="button" data-guest-share aria-label="Compartir app" title="Compartir app"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 10.5 6.8-4M8.6 13.5l6.8 4"/></svg><span class="club-share-label">Compartir app</span></button>
    <details class="club-account-menu" hidden><summary aria-label="Abrir menú de mi cuenta"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/></svg><span>Mi cuenta</span><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg></summary>
      <div class="club-account-panel"><p class="club-account-caption">CUENTA DEL CLUB</p><p class="club-account-name"></p>
        <a href="/mis-datos" data-account-link>Mis datos</a><a href="/mi-club" data-account-link>Mi club</a><a href="/#mis-pedidos" data-account-link>Mis pedidos</a><a href="/mis-inscripciones" data-account-link>Inscripciones y pagos</a><a href="/actividades" data-account-link>Actividades <span data-activity-notices></span></a>
        <a href="/entrenadores" data-coach-link hidden>Área de entrenadores</a>
        <div class="club-admin-options" hidden><p class="club-account-caption">GESTIÓN</p><a href="/panel" data-management-link hidden>Gestión del club</a><a href="/datos-jugadores" data-management-link hidden>Datos de jugadores</a><a href="/#gestion-pedidos" data-store-link hidden>Pedidos de la tienda</a><a href="/revisar-datos" data-management-link hidden>Revisar datos</a><a href="/panel#roles" data-admin-link hidden>Roles y accesos</a></div>
        <button type="button" data-share>Compartir app</button><button type="button" data-logout>Cerrar sesión</button>
      </div></details><button type="button" data-install hidden>Instalar app</button>`;
  host.prepend(bar);
  const verificationNotice = document.createElement('section');
  verificationNotice.className = 'club-verification-notice';
  verificationNotice.hidden = true;
  verificationNotice.setAttribute('role','status');
  bar.after(verificationNotice);
  function showVerification() {
    const result = auth.emailVerification?.();
    if (!result) return;
    if((result.ok||result.sessionActive)&&auth.current()?.user?.email!==result.email){verificationNotice.hidden=true;return;}
    verificationNotice.hidden = false;
    verificationNotice.replaceChildren();
    const title=document.createElement('strong'),text=document.createElement('p');
    title.textContent=result.ok?'¡Bienvenido al Club Balonmano Pinto!':result.sessionActive?'Tienes una sesión válida':'No se ha podido completar la verificación';
    text.textContent=result.ok?'Tu correo está verificado y ya has iniciado sesión con '+result.email+'. Crear la cuenta no envía una inscripción ni un alta de socio. Puedes continuar el trámite que necesites.':result.sessionActive?'El enlace no se ha podido validar, pero hemos comprobado con el club que la sesión de '+result.email+' está activa y su correo está verificado. Puedes continuar con esta cuenta. Crear la cuenta no envía una inscripción ni un alta de socio.':result.message;
    verificationNotice.append(title,text);
    if(result.needsIdentifier){const hint=document.createElement('p');hint.textContent='No se pudo guardar el DNI/NIE. Contacta con el club si no aparece tu descuento de socio.';verificationNotice.append(hint);}
    if(result.ok||result.sessionActive){
      for(const [label,url] of [['Continuar inscripción','/inscripciones'],['Hacerme socio','/socios'],['Ver mis inscripciones','/mis-inscripciones']]){const link=document.createElement('a');link.href=url;link.textContent=label;verificationNotice.append(link);}
    }else{
      const login=document.createElement('button');login.type='button';login.textContent='Iniciar sesión';login.onclick=()=>window.ClubAccount.open();verificationNotice.append(login);
    }
  }
  window.addEventListener('club-email-verified',showVerification);
  auth.getSession().then(showVerification).catch(()=>{});
  const dialog = document.createElement('dialog'); dialog.id = 'clubLoginDialog';
  dialog.setAttribute('aria-labelledby','clubLoginTitle');
  dialog.innerHTML = '<h2 id="clubLoginTitle">Tu cuenta del club</h2><p>Una misma cuenta para tus pedidos, inscripciones y solicitudes de socio.</p><form id="clubCommonLogin"><label>Correo de la cuenta<input name="email" type="email" autocomplete="username" required></label><label>Contraseña<input name="password" type="password" autocomplete="current-password" required></label><div class="club-dialog-actions"><button type="submit">Iniciar sesión</button><button type="button" data-close>Cerrar</button></div></form><p id="clubLoginStatus" role="status"></p><p><a href="/recuperar-cuenta">He olvidado mi contraseña</a></p><p><a href="/?crear-cuenta=1#mis-pedidos" data-create-account>No tengo cuenta · Crear cuenta del club</a></p>';
  document.body.append(dialog);
  const shareUrl='https://tienda-bm-pinto.pages.dev/';
  const shareDialog=document.createElement('dialog');shareDialog.id='clubShareDialog';shareDialog.setAttribute('aria-labelledby','clubShareTitle');
  shareDialog.innerHTML='<h2 id="clubShareTitle">Compartir la app del club</h2><p>Envía el enlace por WhatsApp o cópialo para compartirlo.</p><label>Enlace de la app<input type="text" inputmode="url" readonly autocomplete="off" spellcheck="false" data-share-url></label><div class="club-dialog-actions"><button type="button" data-share-native>Compartir…</button><button type="button" data-share-copy>Copiar enlace</button><button type="button" data-share-close>Cerrar</button></div><p data-share-status role="status" aria-live="polite"></p>';
  document.body.append(shareDialog);
  const shareInput=shareDialog.querySelector('[data-share-url]'),shareStatus=shareDialog.querySelector('[data-share-status]'),nativeShare=shareDialog.querySelector('[data-share-native]'),copyShare=shareDialog.querySelector('[data-share-copy]');
  shareInput.value=shareUrl;let shareRevision=0,shareReturnFocus;
  function openShare(event){if(shareDialog.open)return;shareRevision++;shareStatus.textContent='';shareStatus.removeAttribute('data-kind');nativeShare.hidden=typeof navigator.share!=='function';nativeShare.disabled=false;copyShare.disabled=false;shareReturnFocus=event.currentTarget.hasAttribute('data-guest-share')?event.currentTarget:bar.querySelector('.club-account-menu>summary');shareDialog.showModal();(nativeShare.hidden?copyShare:nativeShare).focus();}
  nativeShare.onclick=async()=>{const current=++shareRevision;nativeShare.disabled=copyShare.disabled=true;shareStatus.textContent='';shareStatus.removeAttribute('data-kind');try{await navigator.share({title:'Club Balonmano Pinto',text:'Tienda, inscripciones y socios del Club Balonmano Pinto.',url:shareUrl});}catch(error){if(current===shareRevision&&shareDialog.open&&error?.name!=='AbortError')shareStatus.textContent='No se pudo abrir la opción de compartir. Puedes copiar el enlace.';}finally{if(current===shareRevision)nativeShare.disabled=copyShare.disabled=false;}};
  copyShare.onclick=async()=>{const current=++shareRevision;nativeShare.disabled=copyShare.disabled=true;shareStatus.textContent='';shareStatus.removeAttribute('data-kind');try{if(typeof navigator.clipboard?.writeText!=='function')throw Error('Copia manual');await navigator.clipboard.writeText(shareUrl);if(current===shareRevision&&shareDialog.open){shareStatus.textContent='Enlace copiado. Ya puedes pegarlo en WhatsApp.';shareStatus.dataset.kind='success';}}catch{if(current===shareRevision&&shareDialog.open){shareInput.focus();shareInput.select();shareStatus.textContent='Mantén pulsado el enlace y elige Copiar, o usa Ctrl+C en el ordenador.';}}finally{if(current===shareRevision)nativeShare.disabled=copyShare.disabled=false;}};
  shareDialog.querySelector('[data-share-close]').onclick=()=>shareDialog.close();
  shareDialog.addEventListener('close',()=>{shareRevision++;shareStatus.textContent='';if(shareReturnFocus?.isConnected&&!shareReturnFocus.hidden)shareReturnFocus.focus();});
  bar.querySelector('[data-guest-share]').onclick=openShare;bar.querySelector('[data-share]').onclick=openShare;
  const form = dialog.querySelector('form'), status = dialog.querySelector('[role=status]');
  let revision = 0, installPrompt;
  function open() { status.textContent = ''; dialog.showModal(); form.elements.email.focus(); }
  async function render() {
    const version = ++revision, session = auth.current();
    nav.hidden = !session;
    document.querySelectorAll('[data-guest-store]').forEach(link=>{link.hidden=Boolean(session);});
    showVerification();
    const name = bar.querySelector('.club-account-name'); name.hidden = !session;
    name.textContent = session?.user?.email || '';
    // El acceso propio de cada pantalla utiliza el mismo diálogo o formulario.
    bar.querySelector('[data-login]').hidden = Boolean(session || document.querySelector('.club-access, form#signin, form#login'));
    const hideShare = document.documentElement.hasAttribute('data-hide-share');
    bar.querySelector('[data-guest-share]').hidden = Boolean(session) || hideShare;
    bar.querySelector('[data-share]').hidden = hideShare;
    const accessLogin = document.querySelector('[data-access-login]');
    if (accessLogin) accessLogin.hidden = Boolean(session);
    bar.querySelector('.club-account-menu').hidden = !session;
    bar.querySelector('[data-public-orders]').hidden = !restrictedStorefront || Boolean(session);
    if(!session)bar.querySelector('.club-account-menu').open=false;
    bar.querySelectorAll('[data-account-link]').forEach(link => { link.hidden = !session || (restrictedStorefront && link.getAttribute('href') === '/mis-inscripciones'); });
    document.querySelectorAll('[data-admin-link]').forEach(link => { link.hidden = true; });
    document.querySelectorAll('[data-management-link],[data-store-link]').forEach(link=>{link.hidden=true;});
    document.querySelectorAll('[data-coach-link]').forEach(link => { link.hidden = true; });
    bar.querySelector('.club-admin-options').hidden=true;
    const [admin,roles] = session ? await Promise.all([auth.isAdmin(),auth.authorized('/rest/v1/rpc/bm_pinto_my_club_roles',{}).catch(()=>({coach:false}))]) : [false,{coach:false}];
    if (version !== revision) return;
    bar.querySelector('[href="/mis-inscripciones"]').hidden = !session || (restrictedStorefront && !admin);
    if(restrictedStorefront)install.hidden=true;
    document.querySelectorAll('[data-admin-link]').forEach(link => { link.hidden = !admin; });
    const management=admin||roles?.manage_club===true,store=admin||roles?.manage_store===true;
    document.querySelectorAll('[data-management-link]').forEach(link=>{link.hidden=!management;});
    document.querySelectorAll('[data-store-link]').forEach(link=>{link.hidden=!store;});
    bar.querySelector('.club-admin-options').hidden=!(admin||management||store);
    document.querySelectorAll('[data-coach-link]').forEach(link=>{link.hidden=!(admin||roles?.coach===true);});
    window.dispatchEvent(new CustomEvent('club-access', {detail:{admin:Boolean(admin),coach:roles?.coach===true,management,store}}));
    const activityBadge=bar.querySelector('[data-activity-notices]');activityBadge.textContent='';
    if(session)auth.authorized('/rest/v1/rpc/bm_pinto_activity_notices_200',{}).then(n=>{
      if(version!==revision)return;const count=(management||roles?.coach?n.requests:0)+(management?n.review:0);
      if(count)activityBadge.textContent=' ('+count+' pendientes)';
    }).catch(()=>{});
  }
  const pageHeader=document.querySelector('main > header.club-header');
  if(pageHeader&&!pageHeader.querySelector('img,.player-avatar')){const crest=document.createElement('img');crest.src='/escudo.png';crest.alt='Escudo del club';pageHeader.prepend(crest);}
  const links = [['Tienda','/'],['Inscripciones','/inscripciones'],['Socios','/socios']];
  let nav = document.querySelector('.club-nav');
  if (!nav) { nav = document.createElement('nav'); (document.querySelector('header') || bar).append(nav); }
  nav.hidden = true;
  nav.className = 'club-navigation'; nav.setAttribute('aria-label','Navegación del club');
  nav.replaceChildren(...links.map(([label,href]) => { const a=document.createElement('a');a.textContent=label;a.href=href;if(location.pathname.replace(/\.html$/,'')===href)a.setAttribute('aria-current','page');return a; }));
  const masthead = document.querySelector('header.club-header, header.club-store-header') ||
    (document.querySelector('#cartButton') ? document.querySelector('header') : null);
  if (masthead) {
    masthead.classList.add('club-masthead');
    let identity = masthead.querySelector('.brand');
    if (!identity) {
      identity = document.createElement('div');identity.className = 'club-identity';
      const crest = masthead.querySelector(':scope > .player-avatar, :scope > img');
      let title = [...masthead.children].find(el=>el.tagName==='DIV'&&el.querySelector('h1'));
      if(!title){title=document.createElement('div');for(const el of [...masthead.children])if(['H1','P'].includes(el.tagName))title.append(el);}
      if (crest) identity.append(crest);
      identity.append(title);
      masthead.prepend(identity);
    }
    identity.classList.add('club-identity');
    masthead.append(bar);
    (masthead.parentElement.querySelector('.club-back-nav') || masthead).after(verificationNotice);
  }
  const install=bar.querySelector('[data-install]');
  // La instalación no debe ensanchar la cabecera en teléfonos.
  install.className='club-install';
  if(masthead)verificationNotice.after(install);
  const accountMenu=bar.querySelector('.club-account-menu');
  document.addEventListener('click',event=>{if(!accountMenu.contains(event.target))accountMenu.open=false;});
  accountMenu.addEventListener('keydown',event=>{if(event.key==='Escape'){accountMenu.open=false;accountMenu.querySelector('summary').focus();}});
  accountMenu.querySelectorAll('a,button').forEach(control=>control.addEventListener('click',()=>{accountMenu.open=false;}));
  dialog.addEventListener('close',()=>{form.elements.password.value='';});
  bar.querySelector('[data-login]').onclick = open;
  document.querySelector('[data-access-login]')?.addEventListener('click', open);
  bar.querySelector('[data-logout]').onclick = async () => { await auth.signOut({returnToStore:true}); };
  dialog.querySelector('[data-close]').onclick = () => dialog.close();
  dialog.querySelector('[data-create-account]').onclick = () => { dialog.close(); window.dispatchEvent(new Event('club-create-account')); };
  form.onsubmit = async event => {
    event.preventDefault(); const button = form.querySelector('[type=submit]'); button.disabled = true;
    status.textContent = 'Iniciando sesión…';
    try { await auth.signIn(form.elements.email.value,form.elements.password.value); form.elements.password.value=''; dialog.close(); }
    catch(error) { status.textContent = error.message; }
    finally { form.elements.password.value='';button.disabled=false; }
  };
  window.ClubAccount = {open};
  auth.subscribe(render); render();
  auth.getSession().then(render).catch(() => {});
  window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); installPrompt=event;install.hidden=restrictedStorefront; });
  install.onclick = async () => { if(!installPrompt)return;await installPrompt.prompt();await installPrompt.userChoice;installPrompt=null;install.hidden=true; };
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
})();
