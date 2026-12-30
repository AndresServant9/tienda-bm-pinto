/* Adaptador de sesión. El catálogo, carrito, precios y envío de pedidos conservan su implementación. */
(() => {
  'use strict';
  const auth = window.ClubAuth;
  // El código de pedido original se conserva para el servidor; se copia un concepto legible.
  function storeConcept(ref,name,date) {
    if (!/^T-\d{6,19}$/.test(ref)) return window.ClubTransfers.concept({kind:'TIENDA',name,date,reference:ref});
    return window.StoreBank.concept(ref,name);
  }
  const checkoutBank=document.getElementById('checkoutTransfer'),reference=document.getElementById('transferReference'),recipient=document.querySelector('#checkoutForm [name=recipient]');
  if(checkoutBank && reference && window.ClubTransfers) {
    const bank=document.createElement('div');
    checkoutBank.append(bank);
    checkoutBank.classList.add('has-transfer-card');
    const update=()=>{
      const ref=reference.textContent.trim(), name=recipient.value.trim();
      if(ref.startsWith('T-') && !name) {
        bank.className='transfer-details';
        bank.textContent='Introduce el nombre del comprador para ver el IBAN y copiar el concepto.';
        return;
      }
      const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid'}).format(new Date());
      window.ClubTransfers.render(bank,storeConcept(ref,name,date));
    };
    new MutationObserver(update).observe(reference,{childList:true,subtree:true,characterData:true});
    recipient.addEventListener('input',update);
    recipient.addEventListener('change',update);
    if(typeof fillCheckoutContact==='function'){
      const originalFill=fillCheckoutContact;
      fillCheckoutContact=(...args)=>{const result=originalFill(...args);update();return result;};
    }
    update();
  }


  const ordersBankHost=document.getElementById('cloudOrdersList');if(ordersBankHost&&window.ClubTransfers)new MutationObserver(()=>{for(const input of ordersBankHost.querySelectorAll('[data-cloud-upload]')){const row=input.closest('article');if(row.querySelector('[data-order-transfer]'))continue;const order=cloudPanel?.orders?.find(o=>o.id===input.dataset.cloudUpload);if(!order)continue;const bank=document.createElement('div');bank.dataset.orderTransfer='';row.insertBefore(bank,input.closest('label'));window.ClubTransfers.render(bank,storeConcept(order.transfer_reference||order.reference,order.recipient,order.created_at));}}).observe(ordersBankHost,{childList:true,subtree:true});
  const canManageStore=()=>auth.canManageStore?auth.canManageStore():auth.isAdmin();
  document.querySelector('header').classList.add('club-store-header');
  const ordersIntro=document.createElement('p');ordersIntro.className='club-orders-intro';
  document.querySelector('#myOrders h2').after(ordersIntro);
  const loginSubmit=historyEmailForm.querySelector('button[type=submit]');
  historyEmailForm.insertBefore(loginSubmit,document.getElementById('historyRegisterToggle'));
  historyEmailForm.elements.email.closest('label').firstChild.textContent='Correo de la cuenta';
  function updateOrdersLayout(){
    document.body.classList.toggle('club-orders-page',location.hash==='#mis-pedidos');
    const signedIn=Boolean(auth.current());
    ordersIntro.textContent=signedIn?'Consulta el estado de tus compras y sus prendas.':'Entra con tu cuenta del club para consultar tus compras. También puedes crear una cuenta si todavía no tienes una.';
    const search=document.getElementById('historySearchLabel');
    if(!signedIn||!document.getElementById('historyOrders').children.length)search.hidden=true;
  }
  async function openStoreManagement(){
    if(location.hash!=='#gestion-pedidos'||!await canManageStore())return;
    if(document.getElementById('cloudPanel').open)return;
    const session=await auth.getSession();if(!session)return;
    clubSession={accessToken:session.access_token,userId:session.user.id};
    await document.getElementById('cloudHeader').onclick();
  }
  window.addEventListener('hashchange',()=>{updateOrdersLayout();openStoreManagement().catch(()=>{});});
  document.addEventListener('click',event=>{
    if(location.hash==='#gestion-pedidos'&&event.target.closest('a[href="/#gestion-pedidos"]')){
      event.preventDefault();openStoreManagement().catch(()=>{});
    }
  });
  auth.subscribe(updateOrdersLayout);updateOrdersLayout();
  for(const link of document.querySelectorAll('a[href*="forms.gle"]')){
    link.href='/socios';link.removeAttribute('target');link.setAttribute('aria-label','Hazte socio del club');
  }
  const delivery=document.createElement('p');delivery.className='club-delivery-estimate';
  delivery.textContent='Plazo estimado de entrega del proveedor Stratio: 6 semanas.';
  const motto=document.createElement('p');motto.className='club-motto';motto.textContent='#ContigoSomosMasGrandes';
  document.querySelector('.hero>div').append(delivery,motto);
  const heroActions=document.createElement('div');heroActions.className='club-hero-actions';
  const catalogLink=document.createElement('a');catalogLink.href='#clubCatalog';catalogLink.textContent='Ver prendas';
  const memberLink=document.querySelector('.hero a');memberLink.classList.add('club-hero-secondary');
  memberLink.before(heroActions);heroActions.append(catalogLink,memberLink);
  const toolbar=document.querySelector('.toolbar');toolbar.id='clubCatalog';
  const searchLabel=document.createElement('label');searchLabel.className='club-catalog-search';searchLabel.textContent='Buscar una prenda';
  const search=document.createElement('input');search.type='search';search.placeholder='Camiseta, chándal, portero…';search.setAttribute('aria-controls','grid');searchLabel.append(search);
  const catalogStatus=document.createElement('p');catalogStatus.className='club-catalog-status';catalogStatus.setAttribute('role','status');catalogStatus.setAttribute('aria-live','polite');
  toolbar.after(searchLabel,catalogStatus);
  const normalized=value=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  function filterCatalog(){
    const query=normalized(search.value);let count=0;
    document.querySelectorAll('#grid .card').forEach(card=>{card.hidden=!normalized(card.querySelector('h3')?.textContent||'').includes(query);if(!card.hidden)count++;});
    catalogStatus.textContent=count?count+' prendas y packs'+(query?' que coinciden con tu búsqueda.':'.'):'No hay prendas que coincidan. Prueba otra búsqueda o categoría.';
    document.querySelectorAll('#filters button').forEach(b=>b.setAttribute('aria-pressed',String(b.classList.contains('active'))));
  }
  search.addEventListener('input',filterCatalog);
  new MutationObserver(filterCatalog).observe(document.querySelector('#grid'),{childList:true});filterCatalog();
  document.querySelectorAll('dialog .close').forEach(button=>button.setAttribute('aria-label','Cerrar ventana'));
  document.getElementById('grid').addEventListener('click',event=>{
    if(event.target.closest('[data-product]')?.dataset.product!=='4')return;
    const variant=document.getElementById('variant');
    if(variant.querySelector('[name=printName]'))return;
    const label=document.createElement('label');label.textContent='Nombre para imprimir (opcional)';
    const input=document.createElement('input');input.name='printName';input.maxLength=30;input.placeholder='Tal como quieres que aparezca';
    label.append(input);variant.append(label);
  });
  const originalOpen = openOrderHistory;
  let currentToken = '', revision = 0, storeUserId=null;
  historyEmailForm.addEventListener('submit', event => {
    if (!historyRegistering) return;
    const id=normalizeMemberId(historyEmailForm.elements.identifier.value);
    const digits=id.slice(0,-1).replace(/^[XYZ]/,letter=>({X:'0',Y:'1',Z:'2'})[letter]);
    if (!/^(?:[0-9]{8}|[XYZ][0-9]{7})[A-Z]$/.test(id) || 'TRWAGMYFPDXBNJZSQVHLCKE'[Number(digits)%23]!==id.slice(-1)) {
      event.preventDefault();event.stopImmediatePropagation();
      historyStatus.textContent='DNI o NIE incorrecto. Revisa el número y la letra del titular.';
      historyEmailForm.elements.identifier.focus();
    }
  },true);
  openOrderHistory = async data => {
    await auth.acceptSession(data);
    // El observador carga el historial usando la misma cuenta que el resto del club.
  };
  historyLogout.onclick = () => auth.signOut({returnToStore:true});
  document.getElementById('clubLogout').onclick = () => auth.signOut({returnToStore:true});
  const oldAdminSubmit = document.getElementById('clubLoginForm');
  oldAdminSubmit.onsubmit = async event => {
    event.preventDefault();
    const button=oldAdminSubmit.querySelector('[type=submit]');button.disabled=true;
    try { await auth.signIn(oldAdminSubmit.elements.email.value,oldAdminSubmit.elements.password.value); }
    catch(error) { document.getElementById('loginStatus').textContent=error.message; }
    finally { oldAdminSubmit.elements.password.value='';button.disabled=false; }
  };
  async function apply(session) {
    const next=session?.access_token || '';
    if (next===currentToken) return;
    currentToken=next;
    if(session?.user.id && session.user.id===storeUserId){
      historyToken=next;historyUser=session.user;
      if(clubSession)clubSession.accessToken=next;
      return;
    }
    storeUserId=session?.user.id || null;
    const version=++revision;
    clearOrderHistory(); clearClubSession();
    document.getElementById('realClubButton').hidden=true;
    if (!session) return;
    try { await originalOpen(session); }
    catch(error) { if(version===revision)historyStatus.textContent=error.message; }
    if (version!==revision) return;
    const admin=await canManageStore();
    if (version!==revision || !admin) return;
    clubSession={accessToken:session.access_token,userId:session.user.id};
    document.getElementById('realClubButton').hidden=false;
    document.getElementById('realClubButton').textContent='Gestión de pedidos';
    document.getElementById('cloudHeader').hidden=false;
    document.getElementById('clubLoginForm').hidden=true;
    document.getElementById('realClubState').hidden=false;
    document.getElementById('realClubEmail').textContent=session.user.email;
    await openStoreManagement();
  }
  document.getElementById('realClubButton').hidden=true;
  auth.subscribe(apply);auth.getSession().then(apply).catch(error=>{historyStatus.textContent=error.message;});
  // Antes de cada operación administrativa, obtener el token vigente sin otro inicio de sesión.
  cloudRpc = async (name,body={}) => {
    if (!await canManageStore()) throw Error('Tu cuenta no tiene permisos para gestionar pedidos.');
    const session=await auth.getSession();
    clubSession={accessToken:session.access_token,userId:session.user.id};
    return auth.authorized('/rest/v1/rpc/'+name,body);
  };
  window.addEventListener('club-create-account',()=>{
    location.hash='mis-pedidos';setHistoryRegistration(true);historyEmailForm.elements.email.focus();
  });
  if (new URLSearchParams(location.search).get('crear-cuenta') === '1') {
    setHistoryRegistration(true);
    history.replaceState({...history.state}, '', '/#mis-pedidos');
  }
  document.getElementById('myOrdersButton').onclick=()=>{location.hash='mis-pedidos';};
})();
