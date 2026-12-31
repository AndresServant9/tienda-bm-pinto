const catalogPhotos = {"camiseta-azul-espalda":"/assets/catalogo/normalizadas/7d7ecac634aa9c031fae.webp","camiseta-azul":"/assets/catalogo/normalizadas/c6754e0c180d0a3d38b6.webp","camiseta-paseo-espalda":"/assets/catalogo/normalizadas/bb7682c73b1a6e710f02.webp","camiseta-paseo":"/assets/catalogo/normalizadas/4ec11c390f92e20ca6fa.webp","camiseta-roja":"/assets/catalogo/normalizadas/d3902065918de7d5ed9f.webp","chandal-espalda":"/assets/catalogo/normalizadas/f84a6b36ddbee5e83248.webp","chandal":"/assets/catalogo/normalizadas/c44589f52ba3c843e1bf.webp","chaqueta-chandal-espalda":"/assets/catalogo/normalizadas/8323762a85dc338d0030.webp","chaqueta-chandal":"/assets/catalogo/normalizadas/1a1b08e1bd14f3a04264.webp","mochila-grande":"/assets/catalogo/normalizadas/92477e5d7e88e3955969.webp","mochila-pequena":"/assets/catalogo/normalizadas/f9f07c1fbfe08d1fb076.webp","pantalon-chandal-recto-espalda":"/assets/catalogo/normalizadas/abda229d2c6c4b08fb3b.webp","pantalon-chandal-recto":"/assets/catalogo/normalizadas/fd5750490303ca5d4f01.webp","pantalon-chandal-slim-espalda":"/assets/catalogo/normalizadas/4d2b18ae7571eea16c4d.webp","pantalon-chandal-slim":"/assets/catalogo/normalizadas/a0a813eb34cf56ce9dfc.webp","pantalon-juego-espalda":"/assets/catalogo/normalizadas/048e64620d8eb75e1366.webp","pantalon-juego":"/assets/catalogo/normalizadas/3151727353f36f39ab1a.webp","pantalon-portero-espalda":"/assets/catalogo/normalizadas/a40312e6676bd6f1f4b3.webp","pantalon-portero":"/assets/catalogo/normalizadas/f34c487542b0ea2914fe.webp","portero-amarilla-espalda":"/assets/catalogo/normalizadas/715d0a1e3afd07cd84ba.webp","portero-amarilla":"/assets/catalogo/normalizadas/796167cf5bd0268a60d8.webp","portero-morada-espalda":"/assets/catalogo/normalizadas/64be56ccaf872a1108fb.webp","portero-morada":"/assets/catalogo/normalizadas/1ab4cf4512adee93d19b.webp","sudadera-cuello-redondo-espalda":"/assets/catalogo/normalizadas/f300521e962fd85e8d52.webp","sudadera-cuello-redondo":"/assets/catalogo/normalizadas/19ed62e1b23c4243f4f1.webp","camiseta-roja-espalda":"/assets/catalogo/normalizadas/c845c359bd38918fc273.webp","pack-recto":"/assets/catalogo/normalizadas/pack-recto.webp","pack-slim":"/assets/catalogo/normalizadas/pack-slim.webp"};
const catalogPhotoSets = {"0":["chandal","chandal-espalda"],"1":["chandal","chandal-espalda"],"2":["camiseta-roja","camiseta-azul"],"6":["sudadera-cuello-redondo","sudadera-cuello-redondo-espalda"],"9":["camiseta-paseo","camiseta-paseo-espalda"],"3":["pantalon-juego","pantalon-juego-espalda"],"4":["portero-morada","portero-amarilla"],"5":["pantalon-portero","pantalon-portero-espalda"],"12":["chaqueta-chandal","chaqueta-chandal-espalda"],"13":["pantalon-chandal-recto","pantalon-chandal-recto-espalda"]};
function productPhotos(id, color) {
  if (id === 2 && color) return color === 'Azul' ? ['camiseta-azul','camiseta-azul-espalda'] : ['camiseta-roja','camiseta-roja-espalda'];
  if (id === 4 && color) {
    const key = color === 'Amarillo' ? 'portero-amarilla' : 'portero-morada';
    return [key, key + '-espalda'];
  }
  if (id === 13 && color === 'Slim') return ['pantalon-chandal-slim','pantalon-chandal-slim-espalda'];
  return catalogPhotoSets[id] || [];
}
const comingSoonProducts = new Set([7, 8, 10, 11, 14]);
const slimPackViews = [
  ['chaqueta-chandal', 'pantalon-chandal-slim'],
  ['chaqueta-chandal-espalda', 'pantalon-chandal-slim-espalda'],
];
function catalogArt(id, name) {
  const photos = id === 0 ? ["pack-recto"] : id === 1 ? ["pack-slim"] : [2,4].includes(id) ? productPhotos(id) : productPhotos(id).slice(0,1);
  if (!photos.length) return art(id);
  return photos.map(key => `<img class="catalog-photo" src="${catalogPhotos[key]}" alt="${esc(name + (id === 2 ? (key.endsWith('roja') ? ' roja' : ' azul') : ''))}" loading="lazy" decoding="async">`).join('');
}
function showProductPhotos(id) {
  const region = $('#productPhotos');
  const keys = productPhotos(id, $('#productForm select[name="color"], #productForm select[name="cut"]')?.value);
  region.hidden = !keys.length;
  region.replaceChildren();
  const views = id === 1 ? slimPackViews : keys.map(key => [key]);
  for (const view of views) {
    const isBack = view[0].endsWith('espalda');
    const figure = document.createElement('figure');
    const images = document.createElement('div');
    if (view.length > 1) images.className = 'product-photo-pair';
    for (const [index, key] of view.entries()) {
      const img = document.createElement('img');
      img.src = catalogPhotos[key];
      const name = id === 1 ? (index === 0 ? 'Chaqueta de chándal' : 'Pantalón slim') : products[id][0];
      img.alt = name + (isBack ? ' · espalda' : ' · frontal');
      img.decoding = 'async';
      images.append(img);
    }
    const caption = document.createElement('figcaption');
    caption.textContent = isBack ? 'Detrás' : 'Delante';
    figure.append(images, caption);
    region.append(figure);
  }
}
const products=[['Pack 3 · Chándal recto','Packs',52,57,'Chaqueta con bolsillos + pantalón recto perchado.'],['Pack 4 · Chándal slim','Packs',52,57,'Chaqueta con bolsillos + pantalón slim con cremallera en bajos.'],['Camiseta de juego','Juego',25,35,'Nombre y número opcionales.'],['Pantalón corto de jugador','Juego',18,25,'Pantalón corto negro con número opcional.'],['Camiseta de portero','Juego',32,40,'Manga larga, en morado o amarillo. Número opcional.'],['Pantalón largo de portero','Juego',25,35,'Pantalón largo negro con número opcional.'],['Sudadera cuello redondo','Paseo',30,40,'Prenda sublimada con número opcional.'],['Sudadera media cremallera','Paseo',32,42,'Prenda sublimada con número opcional.'],['Sudadera con capucha','Paseo',35,45,'Prenda sublimada con número opcional.'],['Camiseta de paseo','Paseo',23,28,'Modelo blanco y rojo de la camiseta técnica. Número opcional.'],['Abrigo con escudo bordado','Paseo',50,60,'Escudo bordado del club.'],['Polo sublimado','Paseo',25,35,'Prenda sublimada con número opcional.'],['Chaqueta de chándal','Paseo',33,38,'Número opcional.'],['Pantalón de chándal','Paseo',25,30,'Elige corte recto o slim. Número opcional.'],['Mochila','Paseo',null,null,'']];
let excelOrderPreview=[];const $=s=>document.querySelector(s),money=n=>n.toLocaleString('es-ES',{style:'currency',currency:'EUR'}),basket=[];let selected=0;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function art(i){if(i>=14)return '<svg viewBox="0 0 240 180" aria-hidden="true"><path d="M95 40V28q25 -20 50 0v12" fill="none" stroke="#182d49" stroke-width="9"/><rect x="70" y="35" width="100" height="125" rx="28" fill="#182d49"/><rect x="82" y="100" width="76" height="46" rx="12" fill="#dc123d"/><path d="M88 108h64" stroke="#dcd637" stroke-width="3"/></svg>';const pack=i<2,pants=i===3||i===5||i===13;return `<svg viewBox="0 0 240 180" aria-hidden="true">${!pants?`<path d="M${pack?33:65} 35 l30 -13 q12 20 24 0 l30 13 25 43 -24 13 -14 -25 v91 h-59 v-91 l-14 25 -24 -13z" fill="${i===2?'#dc123d':'#182d49'}" stroke="#101d2d" stroke-width="3"/><path d="M${pack?75:107} 34 v${pack?120:35}" stroke="#dcd637" stroke-width="3"/><circle cx="${pack?92:124}" cy="56" r="6" fill="#dc123d"/>`:''}${pack||pants?`<path d="M${pack?157:80} 30 h62 l-3 128 h-24 l-5 -85 -6 85 h-24z" fill="#182d49" stroke="#101d2d" stroke-width="3"/>${i===1?'<path d="M160 135v19m51 -19v19" stroke="#dcd637" stroke-width="3"/>':''}`:''}</svg>`}
function priceBlock(p){const member=p[3]>p[2];return `<div class="price-block"><div class="price-general"><span>${member?'Precio general':'Precio'}</span><strong>${money(p[3])}</strong></div>${member?`<div class="price-member"><span>Si eres socio</span><strong>${money(p[2])}</strong></div><p class="price-note"><strong>Te ahorras ${money(p[3]-p[2])}</strong></p>`:''}</div>`}
const productPrice=document.createElement('div');$('#productDesc').after(productPrice);
function render(filter='Todos'){$('#grid').innerHTML=products.map((p,i)=>({p,i})).sort((a,b)=>Number(comingSoonProducts.has(a.i))-Number(comingSoonProducts.has(b.i))).map(({p,i})=>filter!=='Todos'&&p[1]!==filter?'':`<article class="card"><div class="art"><span class="tag">${i<2?'PACK COMPLETO':i>=14?'ACCESORIO':'PRENDA SUELTA'}</span>${catalogArt(i,p[0])}${comingSoonProducts.has(i)?'<span class="coming-soon">Próximamente</span>':''}</div><div class="info"><h3>${p[0]}</h3>${i === 14 ? '' : `<div class="muted">${p[4]}</div>${priceBlock(p)}<button data-product="${i}"${comingSoonProducts.has(i)?' disabled':''}>${comingSoonProducts.has(i)?'No disponible':'Elegir '+(i<2?'pack':'prenda')+' →'}</button>` }</div></article>`).join('')}
const sizes=['6XS','5XS','4XS','3XS','2XS','XS','S','M','L','XL','2XL','3XL','4XL'];
function size(name,title){
  const message=name==='size'?'Elige una talla.':'Elige la '+title.toLowerCase()+'.';
  return `<label>${title}<select name="${name}" required aria-describedby="${name}-error" data-size-required><option value="" selected disabled>Elige talla</option>${sizes.map(s=>`<option>${s}</option>`).join('')}</select><span id="${name}-error" class="club-size-error" hidden>${message}</span></label>`;
}
const productForm=$('#productForm');
productForm.addEventListener('invalid',event=>{
  const field=event.target;
  if(!field.matches('[data-size-required]'))return;
  event.preventDefault();
  field.setAttribute('aria-invalid','true');
  document.getElementById(field.getAttribute('aria-describedby')).hidden=false;
  if(Array.from(productForm.elements).find(control=>control.willValidate&&!control.validity.valid)===field)field.focus();
},true);
productForm.addEventListener('change',event=>{
  const field=event.target;
  if(!field.matches('[data-size-required]')||!field.validity.valid)return;
  field.removeAttribute('aria-invalid');
  document.getElementById(field.getAttribute('aria-describedby')).hidden=true;
});
function number(name,title){return `<label>${title}<input name="${name}" inputmode="numeric" pattern="[1-9][0-9]?" maxlength="2" placeholder="Sin número"></label>`}
$('#grid').onclick=e=>{const b=e.target.closest('[data-product]');if(!b || comingSoonProducts.has(+b.dataset.product))return;selected=+b.dataset.product;let p=products[selected];productPrice.innerHTML=selected===14?'':priceBlock(p);$('#productTitle').textContent=p[0];$('#productDesc').textContent=p[4]+' Elige tu talla habitual. Si necesitas confirmar las medidas, consulta con el club antes de pedir.';$('#productForm').reset();$('#fitField').innerHTML=([2,3,4,5].includes(selected)?'<label>Modelo<select name="fit"><option>Chico</option><option>Chica</option></select></label>':'');$('#variant').innerHTML=(selected<2?`<div class="two">${size('sizeTop','Talla de chaqueta')}${size('sizeBottom','Talla de pantalón')}</div><div class="two">${number('numberTop','Número en chaqueta (opcional)')}${number('numberBottom','Número en pantalón (opcional)')}</div>`:(selected>=14?'':size('size','Talla'))+(selected===2?'<label>Color<select name="color"><option>Rojo</option><option>Azul</option></select></label><label>Nombre para imprimir (opcional)<input name="printName" maxlength="30" placeholder="Tal como quieres que aparezca"></label>':selected===4?'<label>Color<select name="color" required><option>Morado</option><option>Amarillo</option></select></label>':selected===13?'<label>Corte<select name="cut" required><option>Recto</option><option>Slim</option></select></label>':'')+(selected!==10&&selected<14?number('number','Número para imprimir (opcional)'):''));showProductPhotos(selected);$('#product').showModal()};
$('#productForm').addEventListener('change',event=>{if(['color','cut'].includes(event.target.name))showProductPhotos(selected)});
document.querySelectorAll('dialog > button.close').forEach(button => {
  button.addEventListener('click', () => button.closest('dialog').close());
});
render();
$('#filters').onclick=e=>{if(!e.target.dataset.filter)return;document.querySelectorAll('#filters button').forEach(b=>b.classList.toggle('active',b===e.target));render(e.target.dataset.filter)};
// El carrito pertenece a este navegador. Las tarifas se calculan siempre con el catálogo actual.
const cartKey='bm-pinto.cart.v1',cartTTL=7*24*60*60*1000;
let cartSnapshot=null,cartTimer,cartBusy=false,cartInMemory=false;
const floatingCart=document.createElement('button');
floatingCart.id='floatingCart';
floatingCart.type='button';
floatingCart.hidden=true;
floatingCart.setAttribute('aria-haspopup','dialog');
const floatingQty=document.createElement('span');
floatingCart.append($('#cartButton svg').cloneNode(true),floatingQty);
document.querySelector('main').append(floatingCart);
floatingCart.onclick=showCart;
let cartAbove=false;
function refreshFloatingCart(){
  const qty=$('#count').textContent;
  floatingCart.hidden=!cartAbove || !Number(qty);
  floatingQty.textContent=qty;
  floatingCart.setAttribute('aria-label','Abrir carrito ('+qty+')');
}
if('IntersectionObserver' in window){
  new IntersectionObserver(([entry])=>{
    cartAbove=entry.boundingClientRect.bottom<=0;
    refreshFloatingCart();
  }).observe($('#cartButton'));
}
function refreshCount(){
  $('#count').textContent=String(basket.reduce((n,x)=>n+Number(x.data.qty),0));
  refreshFloatingCart();
}
function validCartLine(line){
  if(!line||!Number.isInteger(line.id)||!products[line.id]||comingSoonProducts.has(line.id)||line.name!==products[line.id][0])return false;
  const d=line.data;
  if(!d||typeof d!=='object'||Array.isArray(d))return false;
  const fields={qty:2,notes:300,printName:30,number:2,numberTop:2,numberBottom:2,size:4,sizeTop:4,sizeBottom:4,fit:5,color:8,cut:5};
  if(!Object.entries(d).every(([k,v])=>Object.hasOwn(fields,k)&&typeof v==='string'&&v.length<=fields[k]))return false;
  if(!/^(?:[1-9]|[12]\d|30)$/.test(d.qty))return false;
  if(!['number','numberTop','numberBottom'].every(k=>!d[k]||/^[1-9]\d?$/.test(d[k])))return false;
  if(line.id<2)return sizes.includes(d.sizeTop)&&sizes.includes(d.sizeBottom);
  return sizes.includes(d.size)&&
    (![2,3,4,5].includes(line.id)||['Chico','Chica'].includes(d.fit))&&
    (line.id!==2||['Rojo','Azul'].includes(d.color))&&
    (line.id!==4||['Morado','Amarillo'].includes(d.color))&&
    (line.id!==13||['Recto','Slim'].includes(d.cut));
}
function scheduleCartExpiry(expires){
  clearTimeout(cartTimer);
  if(expires)cartTimer=setTimeout(syncCart,Math.max(1,expires-Date.now()));
}
function saveCart(){
  refreshCount();
  const expires=basket.length?Date.now()+cartTTL:0;
  scheduleCartExpiry(expires);
  cartSnapshot=expires?JSON.stringify({expires,items:basket.map(({id,data})=>({id,name:products[id][0],data}))}):null;
  try{
    cartInMemory=false;
    if(cartSnapshot)localStorage.setItem(cartKey,cartSnapshot);
    else localStorage.removeItem(cartKey);
  }catch{
    cartInMemory=true;
    // Si el navegador bloquea el almacenamiento, sigue disponible en esta página.
    try{localStorage.removeItem(cartKey)}catch{}
  }
}
function syncCart(){
  if(cartBusy||pendingGuestReceipt)return;
  let raw;
  if(cartInMemory)raw=cartSnapshot;
  else try{raw=localStorage.getItem(cartKey)}catch{raw=cartSnapshot}
  let saved;
  try{saved=JSON.parse(raw)}catch{}
  const now=Date.now();
  if(raw!==null&&(!Number.isSafeInteger(saved?.expires)||saved.expires<=now||saved.expires>now+cartTTL||!Array.isArray(saved.items))){
    try{localStorage.removeItem(cartKey)}catch{}
    raw=null;saved=null;
  }
  if(raw===cartSnapshot)return;
  cartSnapshot=raw;
  basket.length=0;
  for(const item of saved?.items||[])if(validCartLine(item))basket.push({id:item.id,data:item.data});
  scheduleCartExpiry(saved?.expires);
  refreshCount();
  if($('#checkout').open)$('#checkout').close();
  if($('#cart').open)showCart();
}
$('#productForm').onsubmit=e=>{e.preventDefault();if(pendingGuestReceipt){$('#product').close();showCart();return;}basket.push({id:selected,data:Object.fromEntries(new FormData(e.target))});saveCart();$('#product').close();showCart()};
function showCart(){if(pendingGuestReceipt){if(!$('#checkout').open)$('#checkout').showModal();return;}if(typeof updateMembershipCart==='function')updateMembershipCart();const member=$('#member').checked || $('#simulateMember').checked;$('#cartItems').innerHTML=basket.length?basket.map((x,i)=>{const p=products[x.id],d=x.data;return `<div class="cartrow"><strong>${p[0]} × ${d.qty}</strong><div class="muted">${x.id<2?`Chaqueta ${esc(d.sizeTop)} · Número: ${esc(d.numberTop||'sin número')}<br>Pantalón ${esc(d.sizeBottom)} · Número: ${esc(d.numberBottom||'sin número')}`:`${d.size?'Talla '+esc(d.size):'Modelo provisional'}${d.fit?' · '+esc(d.fit):''}${d.color?' · '+esc(d.color):''}${d.cut?' · '+esc(d.cut):''}${d.printName?'<br>Nombre: '+esc(d.printName):''}${d.number?'<br>Número: '+esc(d.number):''}`}</div><strong>${money(p[member?2:3]*Number(d.qty))}</strong><div class="cart-quantity"><button type="button" data-quantity="${i}" data-step="-1" aria-label="Reducir cantidad de ${esc(p[0])}" ${Number(d.qty)<=1?'disabled':''}>&minus;</button><span aria-label="Cantidad">${esc(d.qty)}</span><button type="button" data-quantity="${i}" data-step="1" aria-label="Aumentar cantidad de ${esc(p[0])}" ${Number(d.qty)>=30?'disabled':''}>+</button><button type="button" data-remove="${i}">Eliminar</button></div></div>`}).join(''):'<p class="empty">Tu carrito está vacío. Elige tu primera prenda.</p>';$('#total').textContent='Total con tarifa '+(member?'de socio':'general')+': '+money(basket.reduce((n,x)=>n+products[x.id][member?2:3]*Number(x.data.qty),0));$('#checkoutButton').disabled=!basket.length;if(!$('#cart').open)$('#cart').showModal()}
$('#cartButton').onclick=showCart;$('#simulateMember').onchange=showCart;$('#cartItems').onclick = event => {
  const button = event.target.closest('button[data-remove], button[data-quantity]');
  if (!button || pendingGuestReceipt) return;
  const {remove, quantity, step} = button.dataset;
  if (remove !== undefined) {
    basket.splice(Number(remove), 1);
  } else {
    const item = basket[Number(quantity)];
    const next = Number(item.data.qty) + Number(step);
    if (next < 1 || next > 30) return;
    item.data.qty = String(next);
  }
  saveCart();
  showCart();
  if (quantity !== undefined) {
    const controls = $('#cartItems').querySelectorAll('[data-quantity="' + quantity + '"]');
    const nextButton = [...controls].find(control => control.dataset.step === step && !control.disabled);
    (nextButton || [...controls].find(control => !control.disabled))?.focus();
  }
};$('#checkoutForm').elements.recipient.addEventListener('input',e=>e.target.setCustomValidity(''));$('#continueShopping').onclick=()=>$('#cart').close();$('#checkoutButton').onclick=()=>{$('#cart').close();$('#status').hidden=true;updateCheckoutTariff();updateGuestCheckoutMode();$('#checkout').showModal();prepareCheckout()};
;
const templateParts={"[Content_Types].xml": "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\r\n<Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\"><Default Extension=\"bin\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.printerSettings\"/><Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/><Default Extension=\"xml\" ContentType=\"application/xml\"/><Override PartName=\"/xl/workbook.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml\"/><Override PartName=\"/xl/worksheets/sheet1.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml\"/><Override PartName=\"/xl/theme/theme1.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.theme+xml\"/><Override PartName=\"/xl/styles.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml\"/><Override PartName=\"/xl/sharedStrings.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml\"/><Override PartName=\"/customXml/itemProps1.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.customXmlProperties+xml\"/><Override PartName=\"/docProps/core.xml\" ContentType=\"application/vnd.openxmlformats-package.core-properties+xml\"/><Override PartName=\"/docProps/app.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.extended-properties+xml\"/></Types>", "_rels/.rels": "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\r\n<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rId3\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties\" Target=\"docProps/app.xml\"/><Relationship Id=\"rId2\" Type=\"http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties\" Target=\"docProps/core.xml\"/><Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument\" Target=\"xl/workbook.xml\"/></Relationships>", "xl/workbook.xml": "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\r\n<workbook xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\" xmlns:r=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships\" xmlns:mc=\"http://schemas.openxmlformats.org/markup-compatibility/2006\" mc:Ignorable=\"x15 xr xr6 xr10 xr2\" xmlns:x15=\"http://schemas.microsoft.com/office/spreadsheetml/2010/11/main\" xmlns:xr=\"http://schemas.microsoft.com/office/spreadsheetml/2014/revision\" xmlns:xr6=\"http://schemas.microsoft.com/office/spreadsheetml/2016/revision6\" xmlns:xr10=\"http://schemas.microsoft.com/office/spreadsheetml/2016/revision10\" xmlns:xr2=\"http://schemas.microsoft.com/office/spreadsheetml/2015/revision2\"><fileVersion appName=\"xl\" lastEdited=\"7\" lowestEdited=\"5\" rupBuild=\"24334\"/><workbookPr defaultThemeVersion=\"166925\"/><mc:AlternateContent xmlns:mc=\"http://schemas.openxmlformats.org/markup-compatibility/2006\"><mc:Choice Requires=\"x15\"><x15ac:absPath url=\"https://d.docs.live.net/729cb95921455ab0/Escritorio/Stratio/\" xmlns:x15ac=\"http://schemas.microsoft.com/office/spreadsheetml/2010/11/ac\"/></mc:Choice></mc:AlternateContent><xr:revisionPtr revIDLastSave=\"7\" documentId=\"8_{7FE76059-6001-48AC-889C-743B1FC22A3A}\" xr6:coauthVersionLast=\"47\" xr6:coauthVersionMax=\"47\" xr10:uidLastSave=\"{C49AC332-208F-4044-A29D-1110C5368DE0}\"/><bookViews><workbookView xWindow=\"-38520\" yWindow=\"-2055\" windowWidth=\"38640\" windowHeight=\"21120\" xr2:uid=\"{1E175529-E0E1-4834-AE5C-56EA8A58DC11}\"/></bookViews><sheets><sheet name=\"PEDIDO\" sheetId=\"3\" r:id=\"rId1\"/></sheets><calcPr calcId=\"191029\"/><extLst><ext uri=\"{140A7094-0E35-4892-8432-C4D2E57EDEB5}\" xmlns:x15=\"http://schemas.microsoft.com/office/spreadsheetml/2010/11/main\"><x15:workbookPr chartTrackingRefBase=\"1\"/></ext><ext uri=\"{B58B0392-4F1F-4190-BB64-5DF3571DCE5F}\" xmlns:xcalcf=\"http://schemas.microsoft.com/office/spreadsheetml/2018/calcfeatures\"><xcalcf:calcFeatures><xcalcf:feature name=\"microsoft.com:RD\"/><xcalcf:feature name=\"microsoft.com:Single\"/><xcalcf:feature name=\"microsoft.com:FV\"/><xcalcf:feature name=\"microsoft.com:CNMTM\"/><xcalcf:feature name=\"microsoft.com:LET_WF\"/></xcalcf:calcFeatures></ext><ext uri=\"{D14903EA-33C4-47F7-8F05-3474C54BE107}\" xmlns:xlwcv=\"http://schemas.microsoft.com/office/spreadsheetml/2024/workbookCompatibilityVersion\"><xlwcv:version setVersion=\"1\"/></ext></extLst></workbook>", "xl/_rels/workbook.xml.rels": "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\r\n<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rId3\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles\" Target=\"styles.xml\"/><Relationship Id=\"rId2\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme\" Target=\"theme/theme1.xml\"/><Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet\" Target=\"worksheets/sheet1.xml\"/><Relationship Id=\"rId5\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/customXml\" Target=\"../customXml/item1.xml\"/><Relationship Id=\"rId4\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings\" Target=\"sharedStrings.xml\"/></Relationships>", "xl/worksheets/sheet1.xml": "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\r\n<worksheet xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\" xmlns:r=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships\" xmlns:mc=\"http://schemas.openxmlformats.org/markup-compatibility/2006\" mc:Ignorable=\"x14ac xr xr2 xr3\" xmlns:x14ac=\"http://schemas.microsoft.com/office/spreadsheetml/2009/9/ac\" xmlns:xr=\"http://schemas.microsoft.com/office/spreadsheetml/2014/revision\" xmlns:xr2=\"http://schemas.microsoft.com/office/spreadsheetml/2015/revision2\" xmlns:xr3=\"http://schemas.microsoft.com/office/spreadsheetml/2016/revision3\" xr:uid=\"{CA5B4A1B-15BD-4538-A2DB-E52F91B3F122}\"><dimension ref=\"A1:Q140\"/><sheetViews><sheetView tabSelected=\"1\" zoomScale=\"70\" zoomScaleNormal=\"70\" workbookViewId=\"0\"><selection activeCell=\"J14\" sqref=\"J14\"/></sheetView></sheetViews><sheetFormatPr baseColWidth=\"10\" defaultColWidth=\"9.140625\" defaultRowHeight=\"23.25\"/><cols><col min=\"1\" max=\"1\" width=\"46\" customWidth=\"1\"/><col min=\"2\" max=\"2\" width=\"20.7109375\" customWidth=\"1\"/><col min=\"3\" max=\"3\" width=\"20.7109375\" style=\"1\" customWidth=\"1\"/><col min=\"4\" max=\"4\" width=\"20.140625\" style=\"1\" bestFit=\"1\" customWidth=\"1\"/><col min=\"5\" max=\"5\" width=\"16\" style=\"1\" bestFit=\"1\" customWidth=\"1\"/><col min=\"6\" max=\"6\" width=\"11\" style=\"1\" bestFit=\"1\" customWidth=\"1\"/><col min=\"7\" max=\"7\" width=\"31.140625\" style=\"1\" bestFit=\"1\" customWidth=\"1\"/><col min=\"8\" max=\"8\" width=\"12.140625\" style=\"3\" bestFit=\"1\" customWidth=\"1\"/><col min=\"9\" max=\"9\" width=\"55.140625\" style=\"1\" bestFit=\"1\" customWidth=\"1\"/><col min=\"12\" max=\"12\" width=\"33.140625\" customWidth=\"1\"/></cols><sheetData><row r=\"1\" spans=\"1:17\" ht=\"21\"><c r=\"A1\" s=\"2\" t=\"s\"><v>2</v></c><c r=\"B1\" s=\"2\" t=\"s\"><v>1</v></c><c r=\"C1\" s=\"2\" t=\"s\"><v>5</v></c><c r=\"D1\" s=\"2\" t=\"s\"><v>12</v></c><c r=\"E1\" s=\"2\" t=\"s\"><v>7</v></c><c r=\"F1\" s=\"2\" t=\"s\"><v>4</v></c><c r=\"G1\" s=\"2\" t=\"s\"><v>8</v></c><c r=\"H1\" s=\"2\" t=\"s\"><v>0</v></c><c r=\"I1\" s=\"2\" t=\"s\"><v>3</v></c></row><row r=\"2\" spans=\"1:17\" ht=\"26.25\"><c r=\"A2\" s=\"6\"/><c r=\"B2\" s=\"3\"/><c r=\"C2\" s=\"3\"/><c r=\"D2\" s=\"3\"/><c r=\"E2\" s=\"3\"/><c r=\"F2\" s=\"3\"/><c r=\"G2\" s=\"3\"/><c r=\"H2\" s=\"17\"/><c r=\"I2\" s=\"3\"/><c r=\"K2\" s=\"4\" t=\"s\"><v>6</v></c><c r=\"L2\" s=\"5\"/><c r=\"M2\" s=\"5\"/><c r=\"N2\" s=\"5\"/><c r=\"O2\" s=\"5\"/><c r=\"P2\" s=\"5\"/><c r=\"Q2\" s=\"5\"/></row><row r=\"3\" spans=\"1:17\" ht=\"26.25\"><c r=\"A3\" s=\"6\"/><c r=\"B3\" s=\"3\"/><c r=\"C3\" s=\"3\"/><c r=\"D3\" s=\"3\"/><c r=\"E3\" s=\"3\"/><c r=\"F3\" s=\"3\"/><c r=\"G3\" s=\"3\"/><c r=\"H3\" s=\"17\"/><c r=\"I3\" s=\"3\"/><c r=\"K3\" s=\"5\" t=\"s\"><v>9</v></c><c r=\"L3\" s=\"5\"/><c r=\"M3\" s=\"5\"/><c r=\"N3\" s=\"5\"/><c r=\"O3\" s=\"5\"/><c r=\"P3\" s=\"5\"/><c r=\"Q3\" s=\"5\"/></row><row r=\"4\" spans=\"1:17\" ht=\"26.25\"><c r=\"A4\" s=\"7\"/><c r=\"B4\" s=\"3\"/><c r=\"C4\" s=\"3\"/><c r=\"D4\" s=\"3\"/><c r=\"E4\" s=\"3\"/><c r=\"F4\" s=\"3\"/><c r=\"G4\" s=\"3\"/><c r=\"H4\" s=\"17\"/><c r=\"I4\" s=\"3\"/><c r=\"K4\" s=\"5\" t=\"s\"><v>10</v></c><c r=\"L4\" s=\"5\"/><c r=\"M4\" s=\"5\"/><c r=\"N4\" s=\"5\"/><c r=\"O4\" s=\"5\"/><c r=\"P4\" s=\"5\"/><c r=\"Q4\" s=\"5\"/></row><row r=\"5\" spans=\"1:17\" ht=\"26.25\"><c r=\"A5\" s=\"7\"/><c r=\"B5\" s=\"3\"/><c r=\"C5\" s=\"3\"/><c r=\"D5\" s=\"3\"/><c r=\"E5\" s=\"3\"/><c r=\"F5\" s=\"3\"/><c r=\"G5\" s=\"3\"/><c r=\"H5\" s=\"17\"/><c r=\"I5\" s=\"3\"/><c r=\"K5\" s=\"5\" t=\"s\"><v>11</v></c><c r=\"L5\" s=\"5\"/><c r=\"M5\" s=\"5\"/><c r=\"N5\" s=\"5\"/><c r=\"O5\" s=\"5\"/><c r=\"P5\" s=\"5\"/><c r=\"Q5\" s=\"5\"/></row><row r=\"6\" spans=\"1:17\" ht=\"26.25\"><c r=\"A6\" s=\"14\"/><c r=\"B6\" s=\"3\"/><c r=\"C6\" s=\"3\"/><c r=\"D6\" s=\"3\"/><c r=\"E6\" s=\"3\"/><c r=\"F6\" s=\"3\"/><c r=\"G6\" s=\"3\"/><c r=\"H6\" s=\"17\"/><c r=\"I6\" s=\"3\"/><c r=\"K6\" s=\"5\"/><c r=\"L6\" s=\"5\"/><c r=\"M6\" s=\"5\"/><c r=\"N6\" s=\"5\"/><c r=\"O6\" s=\"5\"/><c r=\"P6\" s=\"5\"/><c r=\"Q6\" s=\"5\"/></row><row r=\"7\" spans=\"1:17\"><c r=\"A7\" s=\"8\"/><c r=\"B7\" s=\"3\"/><c r=\"C7\" s=\"3\"/><c r=\"D7\" s=\"3\"/><c r=\"E7\" s=\"3\"/><c r=\"F7\" s=\"3\"/><c r=\"G7\" s=\"3\"/><c r=\"H7\" s=\"17\"/><c r=\"I7\" s=\"3\"/></row><row r=\"8\" spans=\"1:17\"><c r=\"A8\" s=\"8\"/><c r=\"B8\" s=\"3\"/><c r=\"C8\" s=\"3\"/><c r=\"D8\" s=\"3\"/><c r=\"E8\" s=\"3\"/><c r=\"F8\" s=\"3\"/><c r=\"G8\" s=\"3\"/><c r=\"H8\" s=\"17\"/><c r=\"I8\" s=\"3\"/></row><row r=\"9\" spans=\"1:17\"><c r=\"A9\" s=\"14\"/><c r=\"B9\" s=\"3\"/><c r=\"C9\" s=\"3\"/><c r=\"D9\" s=\"3\"/><c r=\"E9\" s=\"3\"/><c r=\"F9\" s=\"3\"/><c r=\"G9\" s=\"3\"/><c r=\"H9\" s=\"17\"/><c r=\"I9\" s=\"3\"/></row><row r=\"10\" spans=\"1:17\"><c r=\"A10\" s=\"9\"/><c r=\"B10\" s=\"3\"/><c r=\"C10\" s=\"3\"/><c r=\"D10\" s=\"3\"/><c r=\"E10\" s=\"3\"/><c r=\"F10\" s=\"3\"/><c r=\"G10\" s=\"3\"/><c r=\"H10\" s=\"17\"/><c r=\"I10\" s=\"3\"/></row><row r=\"11\" spans=\"1:17\"><c r=\"A11\" s=\"9\"/><c r=\"B11\" s=\"3\"/><c r=\"C11\" s=\"3\"/><c r=\"D11\" s=\"3\"/><c r=\"E11\" s=\"3\"/><c r=\"F11\" s=\"3\"/><c r=\"G11\" s=\"3\"/><c r=\"H11\" s=\"17\"/><c r=\"I11\" s=\"3\"/></row><row r=\"12\" spans=\"1:17\"><c r=\"A12\" s=\"14\"/><c r=\"B12\" s=\"3\"/><c r=\"C12\" s=\"3\"/><c r=\"D12\" s=\"3\"/><c r=\"E12\" s=\"3\"/><c r=\"F12\" s=\"3\"/><c r=\"G12\" s=\"3\"/><c r=\"H12\" s=\"17\"/><c r=\"I12\" s=\"3\"/></row><row r=\"13\" spans=\"1:17\"><c r=\"A13\" s=\"10\"/><c r=\"B13\" s=\"3\"/><c r=\"C13\" s=\"3\"/><c r=\"D13\" s=\"3\"/><c r=\"E13\" s=\"3\"/><c r=\"F13\" s=\"3\"/><c r=\"G13\" s=\"3\"/><c r=\"H13\" s=\"17\"/><c r=\"I13\" s=\"3\"/></row><row r=\"14\" spans=\"1:17\"><c r=\"A14\" s=\"10\"/><c r=\"B14\" s=\"3\"/><c r=\"C14\" s=\"3\"/><c r=\"D14\" s=\"3\"/><c r=\"E14\" s=\"3\"/><c r=\"F14\" s=\"3\"/><c r=\"G14\" s=\"3\"/><c r=\"H14\" s=\"17\"/><c r=\"I14\" s=\"3\"/></row><row r=\"15\" spans=\"1:17\"><c r=\"A15\" s=\"14\"/><c r=\"B15\" s=\"3\"/><c r=\"C15\" s=\"3\"/><c r=\"D15\" s=\"3\"/><c r=\"E15\" s=\"3\"/><c r=\"F15\" s=\"3\"/><c r=\"G15\" s=\"3\"/><c r=\"H15\" s=\"17\"/><c r=\"I15\" s=\"3\"/></row><row r=\"16\" spans=\"1:17\"><c r=\"A16\" s=\"11\"/><c r=\"B16\" s=\"3\"/><c r=\"C16\" s=\"3\"/><c r=\"D16\" s=\"3\"/><c r=\"E16\" s=\"3\"/><c r=\"F16\" s=\"3\"/><c r=\"G16\" s=\"3\"/><c r=\"H16\" s=\"17\"/><c r=\"I16\" s=\"3\"/></row><row r=\"17\" spans=\"1:9\"><c r=\"A17\" s=\"11\"/><c r=\"B17\" s=\"3\"/><c r=\"C17\" s=\"3\"/><c r=\"D17\" s=\"3\"/><c r=\"E17\" s=\"3\"/><c r=\"F17\" s=\"3\"/><c r=\"G17\" s=\"3\"/><c r=\"H17\" s=\"17\"/><c r=\"I17\" s=\"3\"/></row><row r=\"18\" spans=\"1:9\"><c r=\"A18\" s=\"14\"/><c r=\"B18\" s=\"3\"/><c r=\"C18\" s=\"3\"/><c r=\"D18\" s=\"3\"/><c r=\"E18\" s=\"3\"/><c r=\"F18\" s=\"3\"/><c r=\"G18\" s=\"3\"/><c r=\"H18\" s=\"17\"/><c r=\"I18\" s=\"3\"/></row><row r=\"19\" spans=\"1:9\"><c r=\"A19\" s=\"12\"/><c r=\"B19\" s=\"3\"/><c r=\"C19\" s=\"3\"/><c r=\"D19\" s=\"3\"/><c r=\"E19\" s=\"3\"/><c r=\"F19\" s=\"3\"/><c r=\"G19\" s=\"3\"/><c r=\"H19\" s=\"17\"/><c r=\"I19\" s=\"3\"/></row><row r=\"20\" spans=\"1:9\"><c r=\"A20\" s=\"12\"/><c r=\"B20\" s=\"3\"/><c r=\"C20\" s=\"3\"/><c r=\"D20\" s=\"3\"/><c r=\"E20\" s=\"3\"/><c r=\"F20\" s=\"3\"/><c r=\"G20\" s=\"3\"/><c r=\"H20\" s=\"17\"/><c r=\"I20\" s=\"3\"/></row><row r=\"21\" spans=\"1:9\"><c r=\"A21\" s=\"14\"/><c r=\"B21\" s=\"3\"/><c r=\"C21\" s=\"3\"/><c r=\"D21\" s=\"3\"/><c r=\"E21\" s=\"3\"/><c r=\"F21\" s=\"3\"/><c r=\"G21\" s=\"3\"/><c r=\"H21\" s=\"17\"/><c r=\"I21\" s=\"3\"/></row><row r=\"22\" spans=\"1:9\"><c r=\"A22\" s=\"13\"/><c r=\"B22\" s=\"3\"/><c r=\"C22\" s=\"3\"/><c r=\"D22\" s=\"3\"/><c r=\"E22\" s=\"3\"/><c r=\"F22\" s=\"3\"/><c r=\"G22\" s=\"3\"/><c r=\"H22\" s=\"17\"/><c r=\"I22\" s=\"3\"/></row><row r=\"23\" spans=\"1:9\"><c r=\"A23\" s=\"13\"/><c r=\"B23\" s=\"3\"/><c r=\"C23\" s=\"3\"/><c r=\"D23\" s=\"3\"/><c r=\"E23\" s=\"3\"/><c r=\"F23\" s=\"3\"/><c r=\"G23\" s=\"3\"/><c r=\"H23\" s=\"17\"/><c r=\"I23\" s=\"3\"/></row><row r=\"24\" spans=\"1:9\"><c r=\"A24\" s=\"14\"/><c r=\"B24\" s=\"3\"/><c r=\"C24\" s=\"3\"/><c r=\"D24\" s=\"3\"/><c r=\"E24\" s=\"3\"/><c r=\"F24\" s=\"3\"/><c r=\"G24\" s=\"3\"/><c r=\"H24\" s=\"17\"/><c r=\"I24\" s=\"3\"/></row><row r=\"25\" spans=\"1:9\"><c r=\"A25\" s=\"14\"/><c r=\"B25\" s=\"3\"/><c r=\"C25\" s=\"3\"/><c r=\"D25\" s=\"3\"/><c r=\"E25\" s=\"3\"/><c r=\"F25\" s=\"3\"/><c r=\"G25\" s=\"3\"/><c r=\"H25\" s=\"17\"/><c r=\"I25\" s=\"3\"/></row><row r=\"26\" spans=\"1:9\"><c r=\"A26\" s=\"14\"/><c r=\"B26\" s=\"3\"/><c r=\"C26\" s=\"3\"/><c r=\"D26\" s=\"3\"/><c r=\"E26\" s=\"3\"/><c r=\"F26\" s=\"3\"/><c r=\"G26\" s=\"3\"/><c r=\"H26\" s=\"17\"/><c r=\"I26\" s=\"3\"/></row><row r=\"27\" spans=\"1:9\"><c r=\"A27\" s=\"14\"/><c r=\"B27\" s=\"3\"/><c r=\"C27\" s=\"3\"/><c r=\"D27\" s=\"3\"/><c r=\"E27\" s=\"3\"/><c r=\"F27\" s=\"3\"/><c r=\"G27\" s=\"3\"/><c r=\"H27\" s=\"17\"/><c r=\"I27\" s=\"3\"/></row><row r=\"28\" spans=\"1:9\"><c r=\"A28\" s=\"15\"/><c r=\"B28\" s=\"1\"/><c r=\"C28\"/><c r=\"E28\" s=\"3\"/><c r=\"F28\" s=\"3\"/><c r=\"G28\" s=\"3\"/><c r=\"H28\" s=\"17\"/><c r=\"I28\" s=\"3\"/></row><row r=\"29\" spans=\"1:9\"><c r=\"A29\" s=\"15\"/><c r=\"B29\" s=\"1\"/><c r=\"C29\"/><c r=\"E29\" s=\"3\"/><c r=\"F29\" s=\"3\"/><c r=\"G29\" s=\"3\"/><c r=\"H29\" s=\"17\"/><c r=\"I29\" s=\"3\"/></row><row r=\"30\" spans=\"1:9\"><c r=\"A30\" s=\"15\"/><c r=\"B30\" s=\"1\"/><c r=\"C30\"/><c r=\"E30\" s=\"3\"/><c r=\"F30\" s=\"3\"/><c r=\"G30\" s=\"3\"/><c r=\"H30\" s=\"17\"/><c r=\"I30\" s=\"3\"/></row><row r=\"31\" spans=\"1:9\"><c r=\"A31\" s=\"15\"/><c r=\"B31\" s=\"1\"/><c r=\"C31\"/><c r=\"E31\" s=\"3\"/><c r=\"F31\" s=\"3\"/><c r=\"G31\" s=\"3\"/><c r=\"H31\" s=\"17\"/><c r=\"I31\" s=\"3\"/></row><row r=\"32\" spans=\"1:9\"><c r=\"A32\" s=\"15\"/><c r=\"E32\" s=\"3\"/><c r=\"F32\" s=\"3\"/><c r=\"G32\" s=\"3\"/><c r=\"H32\" s=\"17\"/><c r=\"I32\" s=\"3\"/></row><row r=\"33\" spans=\"1:9\"><c r=\"A33\" s=\"15\"/><c r=\"E33\" s=\"3\"/><c r=\"F33\" s=\"3\"/><c r=\"G33\" s=\"3\"/><c r=\"H33\" s=\"17\"/><c r=\"I33\" s=\"3\"/></row><row r=\"34\" spans=\"1:9\"><c r=\"A34\" s=\"15\"/><c r=\"E34\" s=\"3\"/><c r=\"F34\" s=\"3\"/><c r=\"G34\" s=\"3\"/><c r=\"H34\" s=\"17\"/><c r=\"I34\" s=\"3\"/></row><row r=\"35\" spans=\"1:9\"><c r=\"A35\" s=\"15\"/><c r=\"E35\" s=\"3\"/><c r=\"F35\" s=\"3\"/><c r=\"G35\" s=\"3\"/><c r=\"H35\" s=\"17\"/><c r=\"I35\" s=\"3\"/></row><row r=\"36\" spans=\"1:9\"><c r=\"A36\" s=\"15\"/><c r=\"E36\" s=\"3\"/><c r=\"F36\" s=\"3\"/><c r=\"G36\" s=\"3\"/><c r=\"H36\" s=\"17\"/><c r=\"I36\" s=\"3\"/></row><row r=\"37\" spans=\"1:9\"><c r=\"A37\" s=\"15\"/><c r=\"E37\" s=\"3\"/><c r=\"F37\" s=\"3\"/><c r=\"G37\" s=\"3\"/><c r=\"H37\" s=\"17\"/><c r=\"I37\" s=\"3\"/></row><row r=\"38\" spans=\"1:9\"><c r=\"A38\" s=\"15\"/><c r=\"E38\" s=\"3\"/><c r=\"F38\" s=\"3\"/><c r=\"G38\" s=\"3\"/><c r=\"H38\" s=\"17\"/><c r=\"I38\" s=\"3\"/></row><row r=\"39\" spans=\"1:9\"><c r=\"A39\" s=\"15\"/><c r=\"E39\" s=\"3\"/><c r=\"F39\" s=\"3\"/><c r=\"G39\" s=\"3\"/><c r=\"H39\" s=\"17\"/><c r=\"I39\" s=\"3\"/></row><row r=\"40\" spans=\"1:9\"><c r=\"A40\" s=\"15\"/><c r=\"E40\" s=\"3\"/><c r=\"F40\" s=\"3\"/><c r=\"G40\" s=\"3\"/><c r=\"H40\" s=\"17\"/><c r=\"I40\" s=\"3\"/></row><row r=\"41\" spans=\"1:9\"><c r=\"A41\" s=\"15\"/><c r=\"E41\" s=\"3\"/><c r=\"F41\" s=\"3\"/><c r=\"G41\" s=\"3\"/><c r=\"H41\" s=\"17\"/><c r=\"I41\" s=\"3\"/></row><row r=\"42\" spans=\"1:9\"><c r=\"A42\" s=\"15\"/><c r=\"E42\" s=\"3\"/><c r=\"F42\" s=\"3\"/><c r=\"G42\" s=\"3\"/><c r=\"H42\" s=\"17\"/><c r=\"I42\" s=\"3\"/></row><row r=\"43\" spans=\"1:9\"><c r=\"A43\" s=\"15\"/><c r=\"E43\" s=\"3\"/><c r=\"F43\" s=\"3\"/><c r=\"G43\" s=\"3\"/><c r=\"H43\" s=\"17\"/><c r=\"I43\" s=\"3\"/></row><row r=\"44\" spans=\"1:9\"><c r=\"A44\" s=\"15\"/><c r=\"E44\" s=\"3\"/><c r=\"F44\" s=\"3\"/><c r=\"G44\" s=\"3\"/><c r=\"H44\" s=\"17\"/><c r=\"I44\" s=\"3\"/></row><row r=\"45\" spans=\"1:9\"><c r=\"A45\" s=\"15\"/><c r=\"E45\" s=\"3\"/><c r=\"F45\" s=\"3\"/><c r=\"G45\" s=\"3\"/><c r=\"H45\" s=\"17\"/><c r=\"I45\" s=\"3\"/></row><row r=\"46\" spans=\"1:9\"><c r=\"A46\" s=\"15\"/><c r=\"E46\" s=\"3\"/><c r=\"F46\" s=\"3\"/><c r=\"G46\" s=\"3\"/><c r=\"H46\" s=\"17\"/><c r=\"I46\" s=\"3\"/></row><row r=\"47\" spans=\"1:9\"><c r=\"A47\" s=\"15\"/><c r=\"E47\" s=\"3\"/><c r=\"F47\" s=\"3\"/><c r=\"G47\" s=\"3\"/><c r=\"H47\" s=\"17\"/><c r=\"I47\" s=\"3\"/></row><row r=\"48\" spans=\"1:9\"><c r=\"A48\" s=\"15\"/><c r=\"E48\" s=\"3\"/><c r=\"F48\" s=\"3\"/><c r=\"G48\" s=\"3\"/><c r=\"H48\" s=\"17\"/><c r=\"I48\" s=\"3\"/></row><row r=\"49\" spans=\"1:9\"><c r=\"A49\" s=\"15\"/><c r=\"E49\" s=\"3\"/><c r=\"F49\" s=\"3\"/><c r=\"G49\" s=\"3\"/><c r=\"H49\" s=\"17\"/><c r=\"I49\" s=\"3\"/></row><row r=\"50\" spans=\"1:9\"><c r=\"A50\" s=\"15\"/><c r=\"E50\" s=\"3\"/><c r=\"F50\" s=\"3\"/><c r=\"G50\" s=\"3\"/><c r=\"H50\" s=\"17\"/><c r=\"I50\" s=\"3\"/></row><row r=\"51\" spans=\"1:9\"><c r=\"A51\" s=\"15\"/><c r=\"E51\" s=\"3\"/><c r=\"F51\" s=\"3\"/><c r=\"G51\" s=\"3\"/><c r=\"H51\" s=\"17\"/><c r=\"I51\" s=\"3\"/></row><row r=\"52\" spans=\"1:9\"><c r=\"A52\" s=\"15\"/><c r=\"E52\" s=\"3\"/><c r=\"F52\" s=\"3\"/><c r=\"G52\" s=\"3\"/><c r=\"H52\" s=\"17\"/><c r=\"I52\" s=\"3\"/></row><row r=\"53\" spans=\"1:9\"><c r=\"A53\" s=\"15\"/><c r=\"E53\" s=\"3\"/><c r=\"F53\" s=\"3\"/><c r=\"G53\" s=\"3\"/><c r=\"H53\" s=\"17\"/><c r=\"I53\" s=\"3\"/></row><row r=\"54\" spans=\"1:9\"><c r=\"A54\" s=\"15\"/><c r=\"E54\" s=\"3\"/><c r=\"F54\" s=\"3\"/><c r=\"G54\" s=\"3\"/><c r=\"H54\" s=\"17\"/><c r=\"I54\" s=\"3\"/></row><row r=\"55\" spans=\"1:9\"><c r=\"A55\" s=\"15\"/><c r=\"E55\" s=\"3\"/><c r=\"F55\" s=\"3\"/><c r=\"G55\" s=\"3\"/><c r=\"H55\" s=\"17\"/><c r=\"I55\" s=\"3\"/></row><row r=\"56\" spans=\"1:9\"><c r=\"A56\" s=\"15\"/><c r=\"E56\" s=\"3\"/><c r=\"F56\" s=\"3\"/><c r=\"G56\" s=\"3\"/><c r=\"H56\" s=\"17\"/><c r=\"I56\" s=\"3\"/></row><row r=\"57\" spans=\"1:9\"><c r=\"A57\" s=\"15\"/><c r=\"E57\" s=\"3\"/><c r=\"F57\" s=\"3\"/><c r=\"G57\" s=\"3\"/><c r=\"H57\" s=\"17\"/><c r=\"I57\" s=\"3\"/></row><row r=\"58\" spans=\"1:9\"><c r=\"A58\" s=\"15\"/><c r=\"E58\" s=\"3\"/><c r=\"F58\" s=\"3\"/><c r=\"G58\" s=\"3\"/><c r=\"H58\" s=\"17\"/><c r=\"I58\" s=\"3\"/></row><row r=\"59\" spans=\"1:9\"><c r=\"A59\" s=\"15\"/><c r=\"E59\" s=\"3\"/><c r=\"F59\" s=\"3\"/><c r=\"G59\" s=\"3\"/><c r=\"H59\" s=\"17\"/><c r=\"I59\" s=\"3\"/></row><row r=\"60\" spans=\"1:9\"><c r=\"A60\" s=\"15\"/><c r=\"E60\" s=\"3\"/><c r=\"F60\" s=\"3\"/><c r=\"G60\" s=\"3\"/><c r=\"H60\" s=\"17\"/><c r=\"I60\" s=\"3\"/></row><row r=\"61\" spans=\"1:9\"><c r=\"A61\" s=\"15\"/><c r=\"E61\" s=\"3\"/><c r=\"F61\" s=\"3\"/><c r=\"G61\" s=\"3\"/><c r=\"H61\" s=\"17\"/><c r=\"I61\" s=\"3\"/></row><row r=\"62\" spans=\"1:9\"><c r=\"A62\" s=\"15\"/><c r=\"E62\" s=\"3\"/><c r=\"F62\" s=\"3\"/><c r=\"G62\" s=\"3\"/><c r=\"H62\" s=\"17\"/><c r=\"I62\" s=\"3\"/></row><row r=\"63\" spans=\"1:9\"><c r=\"A63\" s=\"15\"/><c r=\"E63\" s=\"3\"/><c r=\"F63\" s=\"3\"/><c r=\"G63\" s=\"3\"/><c r=\"H63\" s=\"17\"/><c r=\"I63\" s=\"3\"/></row><row r=\"64\" spans=\"1:9\"><c r=\"A64\" s=\"15\"/><c r=\"E64\" s=\"3\"/><c r=\"F64\" s=\"3\"/><c r=\"G64\" s=\"3\"/><c r=\"H64\" s=\"17\"/><c r=\"I64\" s=\"3\"/></row><row r=\"65\" spans=\"1:9\"><c r=\"A65\" s=\"15\"/><c r=\"E65\" s=\"3\"/><c r=\"F65\" s=\"3\"/><c r=\"G65\" s=\"3\"/><c r=\"H65\" s=\"17\"/><c r=\"I65\" s=\"3\"/></row><row r=\"66\" spans=\"1:9\"><c r=\"A66\" s=\"15\"/><c r=\"E66\" s=\"3\"/><c r=\"F66\" s=\"3\"/><c r=\"G66\" s=\"3\"/><c r=\"H66\" s=\"17\"/><c r=\"I66\" s=\"3\"/></row><row r=\"67\" spans=\"1:9\"><c r=\"A67\" s=\"15\"/><c r=\"E67\" s=\"3\"/><c r=\"F67\" s=\"3\"/><c r=\"G67\" s=\"3\"/><c r=\"H67\" s=\"17\"/><c r=\"I67\" s=\"3\"/></row><row r=\"68\" spans=\"1:9\"><c r=\"A68\" s=\"15\"/><c r=\"E68\" s=\"3\"/><c r=\"F68\" s=\"3\"/><c r=\"G68\" s=\"3\"/><c r=\"H68\" s=\"17\"/><c r=\"I68\" s=\"3\"/></row><row r=\"69\" spans=\"1:9\"><c r=\"A69\" s=\"15\"/><c r=\"E69\" s=\"3\"/><c r=\"F69\" s=\"3\"/><c r=\"G69\" s=\"3\"/><c r=\"H69\" s=\"17\"/><c r=\"I69\" s=\"3\"/></row><row r=\"70\" spans=\"1:9\"><c r=\"A70\" s=\"15\"/><c r=\"E70\" s=\"3\"/><c r=\"F70\" s=\"3\"/><c r=\"G70\" s=\"3\"/><c r=\"H70\" s=\"17\"/><c r=\"I70\" s=\"3\"/></row><row r=\"71\" spans=\"1:9\"><c r=\"A71\" s=\"15\"/><c r=\"E71\" s=\"3\"/><c r=\"F71\" s=\"3\"/><c r=\"G71\" s=\"3\"/><c r=\"H71\" s=\"17\"/><c r=\"I71\" s=\"3\"/></row><row r=\"72\" spans=\"1:9\"><c r=\"A72\" s=\"15\"/><c r=\"E72\" s=\"3\"/><c r=\"F72\" s=\"3\"/><c r=\"G72\" s=\"3\"/><c r=\"H72\" s=\"17\"/><c r=\"I72\" s=\"3\"/></row><row r=\"73\" spans=\"1:9\"><c r=\"A73\" s=\"15\"/><c r=\"E73\" s=\"3\"/><c r=\"F73\" s=\"3\"/><c r=\"G73\" s=\"3\"/><c r=\"H73\" s=\"17\"/><c r=\"I73\" s=\"3\"/></row><row r=\"74\" spans=\"1:9\"><c r=\"A74\" s=\"15\"/><c r=\"E74\" s=\"3\"/><c r=\"F74\" s=\"3\"/><c r=\"G74\" s=\"3\"/><c r=\"H74\" s=\"17\"/><c r=\"I74\" s=\"3\"/></row><row r=\"75\" spans=\"1:9\"><c r=\"A75\" s=\"15\"/><c r=\"E75\" s=\"3\"/><c r=\"F75\" s=\"3\"/><c r=\"G75\" s=\"3\"/><c r=\"H75\" s=\"17\"/><c r=\"I75\" s=\"3\"/></row><row r=\"76\" spans=\"1:9\"><c r=\"A76\" s=\"15\"/><c r=\"E76\" s=\"3\"/><c r=\"F76\" s=\"3\"/><c r=\"G76\" s=\"3\"/><c r=\"H76\" s=\"17\"/><c r=\"I76\" s=\"3\"/></row><row r=\"77\" spans=\"1:9\"><c r=\"A77\" s=\"15\"/><c r=\"E77\" s=\"3\"/><c r=\"F77\" s=\"3\"/><c r=\"G77\" s=\"3\"/><c r=\"H77\" s=\"17\"/><c r=\"I77\" s=\"3\"/></row><row r=\"78\" spans=\"1:9\"><c r=\"A78\" s=\"15\"/><c r=\"E78\" s=\"3\"/><c r=\"F78\" s=\"3\"/><c r=\"G78\" s=\"3\"/><c r=\"H78\" s=\"17\"/><c r=\"I78\" s=\"3\"/></row><row r=\"79\" spans=\"1:9\"><c r=\"A79\" s=\"15\"/><c r=\"E79\" s=\"3\"/><c r=\"F79\" s=\"3\"/><c r=\"G79\" s=\"3\"/><c r=\"H79\" s=\"17\"/><c r=\"I79\" s=\"3\"/></row><row r=\"80\" spans=\"1:9\"><c r=\"A80\" s=\"15\"/><c r=\"E80\" s=\"3\"/><c r=\"F80\" s=\"3\"/><c r=\"G80\" s=\"3\"/><c r=\"H80\" s=\"17\"/><c r=\"I80\" s=\"3\"/></row><row r=\"81\" spans=\"1:9\"><c r=\"A81\" s=\"15\"/><c r=\"E81\" s=\"3\"/><c r=\"F81\" s=\"3\"/><c r=\"G81\" s=\"3\"/><c r=\"H81\" s=\"17\"/><c r=\"I81\" s=\"3\"/></row><row r=\"82\" spans=\"1:9\"><c r=\"A82\" s=\"15\"/><c r=\"E82\" s=\"3\"/><c r=\"F82\" s=\"3\"/><c r=\"G82\" s=\"3\"/><c r=\"H82\" s=\"17\"/><c r=\"I82\" s=\"3\"/></row><row r=\"83\" spans=\"1:9\"><c r=\"A83\" s=\"15\"/><c r=\"E83\" s=\"3\"/><c r=\"F83\" s=\"3\"/><c r=\"G83\" s=\"3\"/><c r=\"H83\" s=\"17\"/><c r=\"I83\" s=\"3\"/></row><row r=\"84\" spans=\"1:9\"><c r=\"A84\" s=\"15\"/><c r=\"E84\" s=\"3\"/><c r=\"F84\" s=\"3\"/><c r=\"G84\" s=\"3\"/><c r=\"H84\" s=\"17\"/><c r=\"I84\" s=\"3\"/></row><row r=\"85\" spans=\"1:9\"><c r=\"A85\" s=\"15\"/><c r=\"E85\" s=\"3\"/><c r=\"F85\" s=\"3\"/><c r=\"G85\" s=\"3\"/><c r=\"H85\" s=\"17\"/><c r=\"I85\" s=\"3\"/></row><row r=\"86\" spans=\"1:9\"><c r=\"A86\" s=\"15\"/><c r=\"E86\" s=\"3\"/><c r=\"F86\" s=\"3\"/><c r=\"G86\" s=\"3\"/><c r=\"H86\" s=\"17\"/><c r=\"I86\" s=\"3\"/></row><row r=\"87\" spans=\"1:9\"><c r=\"A87\" s=\"15\"/><c r=\"E87\" s=\"3\"/><c r=\"F87\" s=\"3\"/><c r=\"G87\" s=\"3\"/><c r=\"H87\" s=\"17\"/><c r=\"I87\" s=\"3\"/></row><row r=\"88\" spans=\"1:9\"><c r=\"A88\" s=\"15\"/><c r=\"E88\" s=\"3\"/><c r=\"F88\" s=\"3\"/><c r=\"G88\" s=\"3\"/><c r=\"H88\" s=\"17\"/><c r=\"I88\" s=\"3\"/></row><row r=\"89\" spans=\"1:9\"><c r=\"A89\" s=\"15\"/><c r=\"E89\" s=\"3\"/><c r=\"F89\" s=\"3\"/><c r=\"G89\" s=\"3\"/><c r=\"H89\" s=\"17\"/><c r=\"I89\" s=\"3\"/></row><row r=\"90\" spans=\"1:9\"><c r=\"A90\" s=\"15\"/><c r=\"E90\" s=\"3\"/><c r=\"F90\" s=\"3\"/><c r=\"G90\" s=\"3\"/><c r=\"H90\" s=\"17\"/><c r=\"I90\" s=\"3\"/></row><row r=\"91\" spans=\"1:9\"><c r=\"A91\" s=\"15\"/><c r=\"E91\" s=\"3\"/><c r=\"F91\" s=\"3\"/><c r=\"G91\" s=\"3\"/><c r=\"H91\" s=\"17\"/><c r=\"I91\" s=\"3\"/></row><row r=\"92\" spans=\"1:9\"><c r=\"A92\" s=\"15\"/><c r=\"E92\" s=\"3\"/><c r=\"F92\" s=\"3\"/><c r=\"G92\" s=\"3\"/><c r=\"H92\" s=\"17\"/><c r=\"I92\" s=\"3\"/></row><row r=\"93\" spans=\"1:9\"><c r=\"A93\" s=\"15\"/><c r=\"E93\" s=\"3\"/><c r=\"F93\" s=\"3\"/><c r=\"G93\" s=\"3\"/><c r=\"H93\" s=\"17\"/><c r=\"I93\" s=\"3\"/></row><row r=\"94\" spans=\"1:9\"><c r=\"A94\" s=\"15\"/><c r=\"E94\" s=\"3\"/><c r=\"F94\" s=\"3\"/><c r=\"G94\" s=\"3\"/><c r=\"H94\" s=\"17\"/><c r=\"I94\" s=\"3\"/></row><row r=\"95\" spans=\"1:9\"><c r=\"A95\" s=\"15\"/><c r=\"E95\" s=\"18\"/><c r=\"F95\" s=\"3\"/><c r=\"G95\" s=\"3\"/><c r=\"H95\" s=\"17\"/><c r=\"I95\" s=\"3\"/></row><row r=\"96\" spans=\"1:9\"><c r=\"A96\" s=\"15\"/><c r=\"E96\" s=\"18\"/><c r=\"F96\" s=\"3\"/><c r=\"G96\" s=\"3\"/><c r=\"H96\" s=\"17\"/><c r=\"I96\" s=\"3\"/></row><row r=\"97\" spans=\"1:9\"><c r=\"A97\" s=\"15\"/><c r=\"E97\" s=\"3\"/><c r=\"F97\" s=\"3\"/><c r=\"G97\" s=\"3\"/><c r=\"H97\" s=\"17\"/><c r=\"I97\" s=\"3\"/></row><row r=\"98\" spans=\"1:9\"><c r=\"A98\" s=\"15\"/><c r=\"E98\" s=\"3\"/><c r=\"F98\" s=\"3\"/><c r=\"G98\" s=\"3\"/><c r=\"H98\" s=\"17\"/><c r=\"I98\" s=\"3\"/></row><row r=\"99\" spans=\"1:9\"><c r=\"A99\" s=\"15\"/><c r=\"E99\" s=\"3\"/><c r=\"F99\" s=\"3\"/><c r=\"G99\" s=\"3\"/><c r=\"H99\" s=\"17\"/><c r=\"I99\" s=\"3\"/></row><row r=\"100\" spans=\"1:9\"><c r=\"A100\" s=\"15\"/><c r=\"E100\" s=\"3\"/><c r=\"F100\" s=\"3\"/><c r=\"G100\" s=\"3\"/><c r=\"H100\" s=\"17\"/><c r=\"I100\" s=\"3\"/></row><row r=\"101\" spans=\"1:9\"><c r=\"A101\" s=\"15\"/><c r=\"E101\" s=\"3\"/><c r=\"F101\" s=\"3\"/><c r=\"G101\" s=\"3\"/><c r=\"H101\" s=\"17\"/><c r=\"I101\" s=\"3\"/></row><row r=\"102\" spans=\"1:9\"><c r=\"A102\" s=\"15\"/><c r=\"E102\" s=\"3\"/><c r=\"F102\" s=\"3\"/><c r=\"G102\" s=\"3\"/><c r=\"H102\" s=\"17\"/><c r=\"I102\" s=\"3\"/></row><row r=\"103\" spans=\"1:9\"><c r=\"A103\" s=\"15\"/><c r=\"E103\" s=\"3\"/><c r=\"F103\" s=\"3\"/><c r=\"G103\" s=\"3\"/><c r=\"H103\" s=\"17\"/><c r=\"I103\" s=\"3\"/></row><row r=\"104\" spans=\"1:9\"><c r=\"A104\" s=\"15\"/><c r=\"E104\" s=\"3\"/><c r=\"F104\" s=\"3\"/><c r=\"G104\" s=\"3\"/><c r=\"H104\" s=\"17\"/><c r=\"I104\" s=\"3\"/></row><row r=\"105\" spans=\"1:9\"><c r=\"A105\" s=\"15\"/><c r=\"E105\" s=\"3\"/><c r=\"F105\" s=\"3\"/><c r=\"G105\" s=\"3\"/><c r=\"H105\" s=\"17\"/><c r=\"I105\" s=\"3\"/></row><row r=\"106\" spans=\"1:9\"><c r=\"A106\" s=\"15\"/><c r=\"E106\" s=\"3\"/><c r=\"F106\" s=\"3\"/><c r=\"G106\" s=\"3\"/><c r=\"H106\" s=\"17\"/><c r=\"I106\" s=\"3\"/></row><row r=\"107\" spans=\"1:9\"><c r=\"A107\" s=\"15\"/><c r=\"E107\" s=\"3\"/><c r=\"F107\" s=\"3\"/><c r=\"G107\" s=\"3\"/><c r=\"H107\" s=\"17\"/><c r=\"I107\" s=\"3\"/></row><row r=\"108\" spans=\"1:9\"><c r=\"A108\" s=\"15\"/><c r=\"E108\" s=\"18\"/><c r=\"F108\" s=\"3\"/><c r=\"G108\" s=\"3\"/><c r=\"H108\" s=\"17\"/><c r=\"I108\" s=\"3\"/></row><row r=\"109\" spans=\"1:9\"><c r=\"A109\" s=\"15\"/><c r=\"E109\" s=\"3\"/><c r=\"F109\" s=\"3\"/><c r=\"G109\" s=\"3\"/><c r=\"H109\" s=\"17\"/><c r=\"I109\" s=\"3\"/></row><row r=\"110\" spans=\"1:9\"><c r=\"A110\" s=\"15\"/><c r=\"E110\" s=\"3\"/><c r=\"F110\" s=\"3\"/><c r=\"G110\" s=\"3\"/><c r=\"H110\" s=\"17\"/><c r=\"I110\" s=\"3\"/></row><row r=\"111\" spans=\"1:9\"><c r=\"A111\" s=\"15\"/><c r=\"E111\" s=\"18\"/><c r=\"F111\" s=\"3\"/><c r=\"G111\" s=\"3\"/><c r=\"H111\" s=\"17\"/><c r=\"I111\" s=\"3\"/></row><row r=\"112\" spans=\"1:9\"><c r=\"A112\" s=\"15\"/><c r=\"E112\" s=\"18\"/><c r=\"F112\" s=\"3\"/><c r=\"G112\" s=\"3\"/><c r=\"H112\" s=\"17\"/><c r=\"I112\" s=\"3\"/></row><row r=\"113\" spans=\"1:9\"><c r=\"A113\" s=\"15\"/><c r=\"E113\" s=\"3\"/><c r=\"F113\" s=\"3\"/><c r=\"G113\" s=\"3\"/><c r=\"H113\" s=\"17\"/><c r=\"I113\" s=\"3\"/></row><row r=\"114\" spans=\"1:9\"><c r=\"A114\" s=\"15\"/><c r=\"E114\" s=\"3\"/><c r=\"F114\" s=\"3\"/><c r=\"G114\" s=\"3\"/><c r=\"H114\" s=\"17\"/><c r=\"I114\" s=\"3\"/></row><row r=\"115\" spans=\"1:9\"><c r=\"A115\" s=\"15\"/><c r=\"E115\" s=\"3\"/><c r=\"F115\" s=\"3\"/><c r=\"G115\" s=\"3\"/><c r=\"H115\" s=\"17\"/><c r=\"I115\" s=\"3\"/></row><row r=\"116\" spans=\"1:9\"><c r=\"A116\" s=\"15\"/><c r=\"E116\" s=\"3\"/><c r=\"F116\" s=\"3\"/><c r=\"G116\" s=\"3\"/><c r=\"H116\" s=\"17\"/><c r=\"I116\" s=\"3\"/></row><row r=\"117\" spans=\"1:9\"><c r=\"A117\" s=\"15\"/><c r=\"E117\" s=\"3\"/><c r=\"F117\" s=\"3\"/><c r=\"G117\" s=\"3\"/><c r=\"H117\" s=\"17\"/><c r=\"I117\" s=\"3\"/></row><row r=\"118\" spans=\"1:9\"><c r=\"A118\" s=\"15\"/><c r=\"E118\" s=\"3\"/><c r=\"F118\" s=\"3\"/><c r=\"G118\" s=\"3\"/><c r=\"H118\" s=\"17\"/><c r=\"I118\" s=\"3\"/></row><row r=\"119\" spans=\"1:9\"><c r=\"A119\" s=\"15\"/><c r=\"E119\" s=\"3\"/><c r=\"F119\" s=\"3\"/><c r=\"G119\" s=\"3\"/><c r=\"H119\" s=\"17\"/><c r=\"I119\" s=\"3\"/></row><row r=\"120\" spans=\"1:9\"><c r=\"A120\" s=\"15\"/><c r=\"E120\" s=\"3\"/><c r=\"F120\" s=\"3\"/><c r=\"G120\" s=\"3\"/><c r=\"H120\" s=\"17\"/><c r=\"I120\" s=\"3\"/></row><row r=\"121\" spans=\"1:9\"><c r=\"A121\" s=\"15\"/><c r=\"E121\" s=\"3\"/><c r=\"F121\" s=\"3\"/><c r=\"G121\" s=\"3\"/><c r=\"H121\" s=\"17\"/><c r=\"I121\" s=\"3\"/></row><row r=\"122\" spans=\"1:9\"><c r=\"A122\" s=\"15\"/><c r=\"E122\" s=\"3\"/><c r=\"F122\" s=\"3\"/><c r=\"G122\" s=\"3\"/><c r=\"H122\" s=\"17\"/><c r=\"I122\" s=\"3\"/></row><row r=\"123\" spans=\"1:9\"><c r=\"A123\" s=\"15\"/><c r=\"E123\" s=\"3\"/><c r=\"F123\" s=\"3\"/><c r=\"G123\" s=\"3\"/><c r=\"H123\" s=\"17\"/><c r=\"I123\" s=\"3\"/></row><row r=\"124\" spans=\"1:9\"><c r=\"A124\" s=\"15\"/><c r=\"E124\" s=\"3\"/><c r=\"F124\" s=\"3\"/><c r=\"G124\" s=\"3\"/><c r=\"H124\" s=\"17\"/><c r=\"I124\" s=\"3\"/></row><row r=\"125\" spans=\"1:9\"><c r=\"A125\" s=\"15\"/><c r=\"E125\" s=\"3\"/><c r=\"F125\" s=\"3\"/><c r=\"G125\" s=\"3\"/><c r=\"H125\" s=\"17\"/><c r=\"I125\" s=\"3\"/></row><row r=\"126\" spans=\"1:9\"><c r=\"A126\" s=\"15\"/><c r=\"E126\" s=\"3\"/><c r=\"F126\" s=\"3\"/><c r=\"G126\" s=\"3\"/><c r=\"H126\" s=\"17\"/><c r=\"I126\" s=\"3\"/></row><row r=\"127\" spans=\"1:9\"><c r=\"A127\" s=\"15\"/><c r=\"E127\" s=\"3\"/><c r=\"F127\" s=\"3\"/><c r=\"G127\" s=\"3\"/><c r=\"H127\" s=\"17\"/><c r=\"I127\" s=\"3\"/></row><row r=\"128\" spans=\"1:9\"><c r=\"A128\" s=\"15\"/><c r=\"E128\" s=\"3\"/><c r=\"F128\" s=\"3\"/><c r=\"G128\" s=\"3\"/><c r=\"H128\" s=\"17\"/><c r=\"I128\" s=\"3\"/></row><row r=\"129\" spans=\"1:9\"><c r=\"A129\" s=\"15\"/><c r=\"E129\" s=\"3\"/><c r=\"F129\" s=\"3\"/><c r=\"G129\" s=\"3\"/><c r=\"H129\" s=\"17\"/><c r=\"I129\" s=\"3\"/></row><row r=\"130\" spans=\"1:9\"><c r=\"A130\" s=\"15\"/><c r=\"E130\" s=\"3\"/><c r=\"F130\" s=\"3\"/><c r=\"G130\" s=\"3\"/><c r=\"H130\" s=\"17\"/><c r=\"I130\" s=\"3\"/></row><row r=\"131\" spans=\"1:9\"><c r=\"A131\" s=\"15\"/><c r=\"E131\" s=\"3\"/><c r=\"F131\" s=\"3\"/><c r=\"G131\" s=\"3\"/><c r=\"H131\" s=\"17\"/><c r=\"I131\" s=\"3\"/></row><row r=\"132\" spans=\"1:9\"><c r=\"A132\" s=\"15\"/><c r=\"E132\" s=\"3\"/><c r=\"F132\" s=\"3\"/><c r=\"G132\" s=\"3\"/><c r=\"H132\" s=\"17\"/><c r=\"I132\" s=\"3\"/></row><row r=\"133\" spans=\"1:9\"><c r=\"A133\" s=\"15\"/><c r=\"E133\" s=\"3\"/><c r=\"F133\" s=\"3\"/><c r=\"G133\" s=\"3\"/><c r=\"H133\" s=\"17\"/><c r=\"I133\" s=\"3\"/></row><row r=\"134\" spans=\"1:9\"><c r=\"A134\" s=\"15\"/><c r=\"E134\" s=\"3\"/><c r=\"F134\" s=\"3\"/><c r=\"G134\" s=\"3\"/><c r=\"H134\" s=\"17\"/><c r=\"I134\" s=\"3\"/></row><row r=\"135\" spans=\"1:9\"><c r=\"A135\" s=\"15\"/><c r=\"E135\" s=\"3\"/><c r=\"F135\" s=\"3\"/><c r=\"G135\" s=\"3\"/><c r=\"H135\" s=\"17\"/><c r=\"I135\" s=\"3\"/></row><row r=\"136\" spans=\"1:9\"><c r=\"A136\" s=\"15\"/><c r=\"B136\" s=\"16\"/><c r=\"C136\" s=\"15\"/><c r=\"D136\"/><c r=\"E136\" s=\"15\"/><c r=\"F136\" s=\"15\"/><c r=\"G136\" s=\"16\"/><c r=\"H136\" s=\"17\"/></row><row r=\"137\" spans=\"1:9\"><c r=\"A137\" s=\"15\"/><c r=\"B137\" s=\"16\"/><c r=\"C137\" s=\"15\"/><c r=\"D137\"/><c r=\"E137\" s=\"15\"/><c r=\"F137\" s=\"15\"/><c r=\"G137\" s=\"16\"/><c r=\"H137\" s=\"17\"/></row><row r=\"138\" spans=\"1:9\"><c r=\"A138\" s=\"15\"/><c r=\"B138\" s=\"16\"/><c r=\"C138\" s=\"15\"/><c r=\"D138\"/><c r=\"E138\" s=\"15\"/><c r=\"F138\" s=\"15\"/><c r=\"G138\" s=\"16\"/><c r=\"H138\" s=\"17\"/></row><row r=\"139\" spans=\"1:9\"><c r=\"A139\" s=\"15\"/><c r=\"B139\" s=\"16\"/><c r=\"C139\" s=\"15\"/><c r=\"D139\"/><c r=\"E139\" s=\"15\"/><c r=\"F139\" s=\"15\"/><c r=\"G139\" s=\"16\"/><c r=\"H139\" s=\"17\"/></row><row r=\"140\" spans=\"1:9\"><c r=\"A140\" s=\"15\"/><c r=\"B140\" s=\"16\"/><c r=\"C140\" s=\"15\"/><c r=\"D140\"/><c r=\"E140\" s=\"15\"/><c r=\"F140\" s=\"15\"/><c r=\"G140\" s=\"16\"/><c r=\"H140\" s=\"17\"/></row></sheetData><phoneticPr fontId=\"2\" type=\"noConversion\"/><pageMargins left=\"0.7\" right=\"0.7\" top=\"0.75\" bottom=\"0.75\" header=\"0.3\" footer=\"0.3\"/><pageSetup paperSize=\"9\" orientation=\"portrait\" horizontalDpi=\"300\" verticalDpi=\"300\" r:id=\"rId1\"/></worksheet>", "xl/theme/theme1.xml": "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\r\n<a:theme xmlns:a=\"http://schemas.openxmlformats.org/drawingml/2006/main\" name=\"Tema de Office\"><a:themeElements><a:clrScheme name=\"Office\"><a:dk1><a:sysClr val=\"windowText\" lastClr=\"000000\"/></a:dk1><a:lt1><a:sysClr val=\"window\" lastClr=\"FFFFFF\"/></a:lt1><a:dk2><a:srgbClr val=\"44546A\"/></a:dk2><a:lt2><a:srgbClr val=\"E7E6E6\"/></a:lt2><a:accent1><a:srgbClr val=\"4472C4\"/></a:accent1><a:accent2><a:srgbClr val=\"ED7D31\"/></a:accent2><a:accent3><a:srgbClr val=\"A5A5A5\"/></a:accent3><a:accent4><a:srgbClr val=\"FFC000\"/></a:accent4><a:accent5><a:srgbClr val=\"5B9BD5\"/></a:accent5><a:accent6><a:srgbClr val=\"70AD47\"/></a:accent6><a:hlink><a:srgbClr val=\"0563C1\"/></a:hlink><a:folHlink><a:srgbClr val=\"954F72\"/></a:folHlink></a:clrScheme><a:fontScheme name=\"Office\"><a:majorFont><a:latin typeface=\"Calibri Light\" panose=\"020F0302020204030204\"/><a:ea typeface=\"\"/><a:cs typeface=\"\"/><a:font script=\"Jpan\" typeface=\"\u6e38\u30b4\u30b7\u30c3\u30af Light\"/><a:font script=\"Hang\" typeface=\"\ub9d1\uc740 \uace0\ub515\"/><a:font script=\"Hans\" typeface=\"\u7b49\u7ebf Light\"/><a:font script=\"Hant\" typeface=\"\u65b0\u7d30\u660e\u9ad4\"/><a:font script=\"Arab\" typeface=\"Times New Roman\"/><a:font script=\"Hebr\" typeface=\"Times New Roman\"/><a:font script=\"Thai\" typeface=\"Tahoma\"/><a:font script=\"Ethi\" typeface=\"Nyala\"/><a:font script=\"Beng\" typeface=\"Vrinda\"/><a:font script=\"Gujr\" typeface=\"Shruti\"/><a:font script=\"Khmr\" typeface=\"MoolBoran\"/><a:font script=\"Knda\" typeface=\"Tunga\"/><a:font script=\"Guru\" typeface=\"Raavi\"/><a:font script=\"Cans\" typeface=\"Euphemia\"/><a:font script=\"Cher\" typeface=\"Plantagenet Cherokee\"/><a:font script=\"Yiii\" typeface=\"Microsoft Yi Baiti\"/><a:font script=\"Tibt\" typeface=\"Microsoft Himalaya\"/><a:font script=\"Thaa\" typeface=\"MV Boli\"/><a:font script=\"Deva\" typeface=\"Mangal\"/><a:font script=\"Telu\" typeface=\"Gautami\"/><a:font script=\"Taml\" typeface=\"Latha\"/><a:font script=\"Syrc\" typeface=\"Estrangelo Edessa\"/><a:font script=\"Orya\" typeface=\"Kalinga\"/><a:font script=\"Mlym\" typeface=\"Kartika\"/><a:font script=\"Laoo\" typeface=\"DokChampa\"/><a:font script=\"Sinh\" typeface=\"Iskoola Pota\"/><a:font script=\"Mong\" typeface=\"Mongolian Baiti\"/><a:font script=\"Viet\" typeface=\"Times New Roman\"/><a:font script=\"Uigh\" typeface=\"Microsoft Uighur\"/><a:font script=\"Geor\" typeface=\"Sylfaen\"/><a:font script=\"Armn\" typeface=\"Arial\"/><a:font script=\"Bugi\" typeface=\"Leelawadee UI\"/><a:font script=\"Bopo\" typeface=\"Microsoft JhengHei\"/><a:font script=\"Java\" typeface=\"Javanese Text\"/><a:font script=\"Lisu\" typeface=\"Segoe UI\"/><a:font script=\"Mymr\" typeface=\"Myanmar Text\"/><a:font script=\"Nkoo\" typeface=\"Ebrima\"/><a:font script=\"Olck\" typeface=\"Nirmala UI\"/><a:font script=\"Osma\" typeface=\"Ebrima\"/><a:font script=\"Phag\" typeface=\"Phagspa\"/><a:font script=\"Syrn\" typeface=\"Estrangelo Edessa\"/><a:font script=\"Syrj\" typeface=\"Estrangelo Edessa\"/><a:font script=\"Syre\" typeface=\"Estrangelo Edessa\"/><a:font script=\"Sora\" typeface=\"Nirmala UI\"/><a:font script=\"Tale\" typeface=\"Microsoft Tai Le\"/><a:font script=\"Talu\" typeface=\"Microsoft New Tai Lue\"/><a:font script=\"Tfng\" typeface=\"Ebrima\"/></a:majorFont><a:minorFont><a:latin typeface=\"Calibri\" panose=\"020F0502020204030204\"/><a:ea typeface=\"\"/><a:cs typeface=\"\"/><a:font script=\"Jpan\" typeface=\"\u6e38\u30b4\u30b7\u30c3\u30af\"/><a:font script=\"Hang\" typeface=\"\ub9d1\uc740 \uace0\ub515\"/><a:font script=\"Hans\" typeface=\"\u7b49\u7ebf\"/><a:font script=\"Hant\" typeface=\"\u65b0\u7d30\u660e\u9ad4\"/><a:font script=\"Arab\" typeface=\"Arial\"/><a:font script=\"Hebr\" typeface=\"Arial\"/><a:font script=\"Thai\" typeface=\"Tahoma\"/><a:font script=\"Ethi\" typeface=\"Nyala\"/><a:font script=\"Beng\" typeface=\"Vrinda\"/><a:font script=\"Gujr\" typeface=\"Shruti\"/><a:font script=\"Khmr\" typeface=\"DaunPenh\"/><a:font script=\"Knda\" typeface=\"Tunga\"/><a:font script=\"Guru\" typeface=\"Raavi\"/><a:font script=\"Cans\" typeface=\"Euphemia\"/><a:font script=\"Cher\" typeface=\"Plantagenet Cherokee\"/><a:font script=\"Yiii\" typeface=\"Microsoft Yi Baiti\"/><a:font script=\"Tibt\" typeface=\"Microsoft Himalaya\"/><a:font script=\"Thaa\" typeface=\"MV Boli\"/><a:font script=\"Deva\" typeface=\"Mangal\"/><a:font script=\"Telu\" typeface=\"Gautami\"/><a:font script=\"Taml\" typeface=\"Latha\"/><a:font script=\"Syrc\" typeface=\"Estrangelo Edessa\"/><a:font script=\"Orya\" typeface=\"Kalinga\"/><a:font script=\"Mlym\" typeface=\"Kartika\"/><a:font script=\"Laoo\" typeface=\"DokChampa\"/><a:font script=\"Sinh\" typeface=\"Iskoola Pota\"/><a:font script=\"Mong\" typeface=\"Mongolian Baiti\"/><a:font script=\"Viet\" typeface=\"Arial\"/><a:font script=\"Uigh\" typeface=\"Microsoft Uighur\"/><a:font script=\"Geor\" typeface=\"Sylfaen\"/><a:font script=\"Armn\" typeface=\"Arial\"/><a:font script=\"Bugi\" typeface=\"Leelawadee UI\"/><a:font script=\"Bopo\" typeface=\"Microsoft JhengHei\"/><a:font script=\"Java\" typeface=\"Javanese Text\"/><a:font script=\"Lisu\" typeface=\"Segoe UI\"/><a:font script=\"Mymr\" typeface=\"Myanmar Text\"/><a:font script=\"Nkoo\" typeface=\"Ebrima\"/><a:font script=\"Olck\" typeface=\"Nirmala UI\"/><a:font script=\"Osma\" typeface=\"Ebrima\"/><a:font script=\"Phag\" typeface=\"Phagspa\"/><a:font script=\"Syrn\" typeface=\"Estrangelo Edessa\"/><a:font script=\"Syrj\" typeface=\"Estrangelo Edessa\"/><a:font script=\"Syre\" typeface=\"Estrangelo Edessa\"/><a:font script=\"Sora\" typeface=\"Nirmala UI\"/><a:font script=\"Tale\" typeface=\"Microsoft Tai Le\"/><a:font script=\"Talu\" typeface=\"Microsoft New Tai Lue\"/><a:font script=\"Tfng\" typeface=\"Ebrima\"/></a:minorFont></a:fontScheme><a:fmtScheme name=\"Office\"><a:fillStyleLst><a:solidFill><a:schemeClr val=\"phClr\"/></a:solidFill><a:gradFill rotWithShape=\"1\"><a:gsLst><a:gs pos=\"0\"><a:schemeClr val=\"phClr\"><a:lumMod val=\"110000\"/><a:satMod val=\"105000\"/><a:tint val=\"67000\"/></a:schemeClr></a:gs><a:gs pos=\"50000\"><a:schemeClr val=\"phClr\"><a:lumMod val=\"105000\"/><a:satMod val=\"103000\"/><a:tint val=\"73000\"/></a:schemeClr></a:gs><a:gs pos=\"100000\"><a:schemeClr val=\"phClr\"><a:lumMod val=\"105000\"/><a:satMod val=\"109000\"/><a:tint val=\"81000\"/></a:schemeClr></a:gs></a:gsLst><a:lin ang=\"5400000\" scaled=\"0\"/></a:gradFill><a:gradFill rotWithShape=\"1\"><a:gsLst><a:gs pos=\"0\"><a:schemeClr val=\"phClr\"><a:satMod val=\"103000\"/><a:lumMod val=\"102000\"/><a:tint val=\"94000\"/></a:schemeClr></a:gs><a:gs pos=\"50000\"><a:schemeClr val=\"phClr\"><a:satMod val=\"110000\"/><a:lumMod val=\"100000\"/><a:shade val=\"100000\"/></a:schemeClr></a:gs><a:gs pos=\"100000\"><a:schemeClr val=\"phClr\"><a:lumMod val=\"99000\"/><a:satMod val=\"120000\"/><a:shade val=\"78000\"/></a:schemeClr></a:gs></a:gsLst><a:lin ang=\"5400000\" scaled=\"0\"/></a:gradFill></a:fillStyleLst><a:lnStyleLst><a:ln w=\"6350\" cap=\"flat\" cmpd=\"sng\" algn=\"ctr\"><a:solidFill><a:schemeClr val=\"phClr\"/></a:solidFill><a:prstDash val=\"solid\"/><a:miter lim=\"800000\"/></a:ln><a:ln w=\"12700\" cap=\"flat\" cmpd=\"sng\" algn=\"ctr\"><a:solidFill><a:schemeClr val=\"phClr\"/></a:solidFill><a:prstDash val=\"solid\"/><a:miter lim=\"800000\"/></a:ln><a:ln w=\"19050\" cap=\"flat\" cmpd=\"sng\" algn=\"ctr\"><a:solidFill><a:schemeClr val=\"phClr\"/></a:solidFill><a:prstDash val=\"solid\"/><a:miter lim=\"800000\"/></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst><a:outerShdw blurRad=\"57150\" dist=\"19050\" dir=\"5400000\" algn=\"ctr\" rotWithShape=\"0\"><a:srgbClr val=\"000000\"><a:alpha val=\"63000\"/></a:srgbClr></a:outerShdw></a:effectLst></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val=\"phClr\"/></a:solidFill><a:solidFill><a:schemeClr val=\"phClr\"><a:tint val=\"95000\"/><a:satMod val=\"170000\"/></a:schemeClr></a:solidFill><a:gradFill rotWithShape=\"1\"><a:gsLst><a:gs pos=\"0\"><a:schemeClr val=\"phClr\"><a:tint val=\"93000\"/><a:satMod val=\"150000\"/><a:shade val=\"98000\"/><a:lumMod val=\"102000\"/></a:schemeClr></a:gs><a:gs pos=\"50000\"><a:schemeClr val=\"phClr\"><a:tint val=\"98000\"/><a:satMod val=\"130000\"/><a:shade val=\"90000\"/><a:lumMod val=\"103000\"/></a:schemeClr></a:gs><a:gs pos=\"100000\"><a:schemeClr val=\"phClr\"><a:shade val=\"63000\"/><a:satMod val=\"120000\"/></a:schemeClr></a:gs></a:gsLst><a:lin ang=\"5400000\" scaled=\"0\"/></a:gradFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/><a:extLst><a:ext uri=\"{05A4C25C-085E-4340-85A3-A5531E510DB2}\"><thm15:themeFamily xmlns:thm15=\"http://schemas.microsoft.com/office/thememl/2012/main\" name=\"Office Theme\" id=\"{62F939B6-93AF-4DB8-9C6B-D6C7DFDC589F}\" vid=\"{4A3C46E8-61CC-4603-A589-7422A47A8E4A}\"/></a:ext></a:extLst></a:theme>", "xl/styles.xml": "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\r\n<styleSheet xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\" xmlns:mc=\"http://schemas.openxmlformats.org/markup-compatibility/2006\" mc:Ignorable=\"x14ac x16r2 xr\" xmlns:x14ac=\"http://schemas.microsoft.com/office/spreadsheetml/2009/9/ac\" xmlns:x16r2=\"http://schemas.microsoft.com/office/spreadsheetml/2015/02/main\" xmlns:xr=\"http://schemas.microsoft.com/office/spreadsheetml/2014/revision\"><fonts count=\"9\"><font><sz val=\"11\"/><color theme=\"1\"/><name val=\"Calibri\"/><family val=\"2\"/><scheme val=\"minor\"/></font><font><sz val=\"11\"/><color rgb=\"FF006100\"/><name val=\"Calibri\"/><family val=\"2\"/><scheme val=\"minor\"/></font><font><sz val=\"8\"/><name val=\"Calibri\"/><family val=\"2\"/><scheme val=\"minor\"/></font><font><sz val=\"16\"/><color rgb=\"FFFCFCFC\"/><name val=\"Calibri\"/><family val=\"2\"/><scheme val=\"minor\"/></font><font><sz val=\"18\"/><color theme=\"1\"/><name val=\"Calibri\"/><family val=\"2\"/><scheme val=\"minor\"/></font><font><sz val=\"20\"/><color theme=\"1\"/><name val=\"Calibri (Cuerpo)\"/></font><font><sz val=\"20\"/><color theme=\"1\"/><name val=\"Calibri\"/><family val=\"2\"/><scheme val=\"minor\"/></font><font><sz val=\"18\"/><color theme=\"1\"/><name val=\"Calibri\"/><family val=\"2\"/></font><font><sz val=\"18\"/><name val=\"Calibri\"/><family val=\"2\"/></font></fonts><fills count=\"5\"><fill><patternFill patternType=\"none\"/></fill><fill><patternFill patternType=\"gray125\"/></fill><fill><patternFill patternType=\"solid\"><fgColor rgb=\"FFC6EFCE\"/></patternFill></fill><fill><patternFill patternType=\"solid\"><fgColor theme=\"4\"/><bgColor indexed=\"64\"/></patternFill></fill><fill><patternFill patternType=\"solid\"><fgColor rgb=\"FFC00000\"/><bgColor indexed=\"64\"/></patternFill></fill></fills><borders count=\"2\"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style=\"thin\"><color indexed=\"64\"/></left><right style=\"thin\"><color indexed=\"64\"/></right><top style=\"thin\"><color indexed=\"64\"/></top><bottom style=\"thin\"><color indexed=\"64\"/></bottom><diagonal/></border></borders><cellStyleXfs count=\"2\"><xf numFmtId=\"0\" fontId=\"0\" fillId=\"0\" borderId=\"0\"/><xf numFmtId=\"0\" fontId=\"1\" fillId=\"2\" borderId=\"0\" applyNumberFormat=\"0\" applyBorder=\"0\" applyAlignment=\"0\" applyProtection=\"0\"/></cellStyleXfs><cellXfs count=\"19\"><xf numFmtId=\"0\" fontId=\"0\" fillId=\"0\" borderId=\"0\" xfId=\"0\"/><xf numFmtId=\"49\" fontId=\"0\" fillId=\"0\" borderId=\"0\" xfId=\"0\" applyNumberFormat=\"1\"/><xf numFmtId=\"49\" fontId=\"3\" fillId=\"3\" borderId=\"1\" xfId=\"1\" applyNumberFormat=\"1\" applyFont=\"1\" applyFill=\"1\" applyBorder=\"1\" applyAlignment=\"1\"><alignment horizontal=\"center\"/></xf><xf numFmtId=\"49\" fontId=\"4\" fillId=\"0\" borderId=\"0\" xfId=\"0\" applyNumberFormat=\"1\" applyFont=\"1\"/><xf numFmtId=\"0\" fontId=\"5\" fillId=\"0\" borderId=\"0\" xfId=\"0\" applyFont=\"1\"/><xf numFmtId=\"0\" fontId=\"6\" fillId=\"0\" borderId=\"0\" xfId=\"0\" applyFont=\"1\"/><xf numFmtId=\"0\" fontId=\"7\" fillId=\"0\" borderId=\"0\" xfId=\"0\" applyFont=\"1\" applyAlignment=\"1\"><alignment horizontal=\"center\"/></xf><xf numFmtId=\"0\" fontId=\"7\" fillId=\"0\" borderId=\"0\" xfId=\"0\" applyFont=\"1\" applyAlignment=\"1\"><alignment horizontal=\"center\"/></xf><xf numFmtId=\"0\" fontId=\"7\" fillId=\"0\" borderId=\"0\" xfId=\"0\" applyFont=\"1\" applyAlignment=\"1\"><alignment horizontal=\"center\"/></xf><xf numFmtId=\"0\" fontId=\"7\" fillId=\"0\" borderId=\"0\" xfId=\"0\" applyFont=\"1\" applyAlignment=\"1\"><alignment horizontal=\"center\"/></xf><xf numFmtId=\"0\" fontId=\"7\" fillId=\"0\" borderId=\"0\" xfId=\"0\" applyFont=\"1\" applyAlignment=\"1\"><alignment horizontal=\"center\"/></xf><xf numFmtId=\"0\" fontId=\"7\" fillId=\"0\" borderId=\"0\" xfId=\"0\" applyFont=\"1\" applyAlignment=\"1\"><alignment horizontal=\"center\"/></xf><xf numFmtId=\"0\" fontId=\"7\" fillId=\"0\" borderId=\"0\" xfId=\"0\" applyFont=\"1\" applyAlignment=\"1\"><alignment horizontal=\"center\"/></xf><xf numFmtId=\"0\" fontId=\"7\" fillId=\"0\" borderId=\"0\" xfId=\"0\" applyFont=\"1\" applyAlignment=\"1\"><alignment horizontal=\"center\"/></xf><xf numFmtId=\"0\" fontId=\"7\" fillId=\"0\" borderId=\"0\" xfId=\"0\" applyFont=\"1\" applyAlignment=\"1\"><alignment horizontal=\"center\"/></xf><xf numFmtId=\"0\" fontId=\"8\" fillId=\"0\" borderId=\"0\" xfId=\"0\" applyFont=\"1\" applyAlignment=\"1\"><alignment horizontal=\"center\"/></xf><xf numFmtId=\"49\" fontId=\"8\" fillId=\"0\" borderId=\"0\" xfId=\"0\" applyNumberFormat=\"1\" applyFont=\"1\" applyAlignment=\"1\"><alignment horizontal=\"center\"/></xf><xf numFmtId=\"0\" fontId=\"4\" fillId=\"0\" borderId=\"0\" xfId=\"0\" applyNumberFormat=\"1\" applyFont=\"1\"/><xf numFmtId=\"49\" fontId=\"0\" fillId=\"4\" borderId=\"0\" xfId=\"0\" applyNumberFormat=\"1\" applyFill=\"1\"/></cellXfs><cellStyles count=\"2\"><cellStyle name=\"Bueno\" xfId=\"1\" builtinId=\"26\"/><cellStyle name=\"Normal\" xfId=\"0\" builtinId=\"0\"/></cellStyles><dxfs count=\"0\"/><tableStyles count=\"0\" defaultTableStyle=\"TableStyleMedium2\" defaultPivotStyle=\"PivotStyleLight16\"/><colors><mruColors><color rgb=\"FFFCFCFC\"/></mruColors></colors><extLst><ext uri=\"{EB79DEF2-80B8-43e5-95BD-54CBDDF9020C}\" xmlns:x14=\"http://schemas.microsoft.com/office/spreadsheetml/2009/9/main\"><x14:slicerStyles defaultSlicerStyle=\"SlicerStyleLight1\"/></ext><ext uri=\"{9260A510-F301-46a8-8635-F512D64BE5F5}\" xmlns:x15=\"http://schemas.microsoft.com/office/spreadsheetml/2010/11/main\"><x15:timelineStyles defaultTimelineStyle=\"TimeSlicerStyleLight1\"/></ext></extLst></styleSheet>", "xl/sharedStrings.xml": "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\r\n<sst xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\" count=\"13\" uniqueCount=\"13\"><si><t>Cantidad</t></si><si><t>Color</t></si><si><t xml:space=\"preserve\">TIPO DE PRENDA </t></si><si><t xml:space=\"preserve\">OBSERVACIONES </t></si><si><t>Talla (1)</t></si><si><t xml:space=\"preserve\">CHICO/A </t></si><si><t xml:space=\"preserve\">Por favor ordenar por prenda , color y tallas </t></si><si><t xml:space=\"preserve\">N\u00famero (2) </t></si><si><t xml:space=\"preserve\">Categoria (3) </t></si><si><t xml:space=\"preserve\">(1) En esta columna de nombre indicar tal y como se quiere impreso en el dorsal ,  por ejemplo todo con may\u00fasculas y tildes si procede . </t></si><si><t xml:space=\"preserve\">(2) Aqu\u00ed debe figurar el n\u00famero que se quiere impreso en el dorsal . </t></si><si><t xml:space=\"preserve\">(3) ALEV\u00cdN, INFANTIL, CADETE, JUVENIL, SENIOR ETC.  ( RELLENAR SOLO  SI PROCEDE) </t></si><si><t>NOMBRE (1)</t></si></sst>", "xl/worksheets/_rels/sheet1.xml.rels": "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\r\n<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/printerSettings\" Target=\"../printerSettings/printerSettings1.bin\"/></Relationships>", "xl/printerSettings/printerSettings1.bin": {"base64": "SABQADYARgBGAEQAMwA5ACAAKABIAFAAIABEAGUAcwBrAEoAZQB0ACAAMwA3ADAAMAAgAHMAZQByAGkAZQAAAAEEAwbcAJgJA68AAgEACQCaCzQIZAABAAEBLAECAAEALAEDAAEAQQA0AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAABAAAAAgAAAAEAAAD/////R0lTNAAAAAAAAAAAAAAAAERJTlUiAHgB1APEBTaHiVUAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAAAAAEAAAAJAAAAAAABAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB4AQAAU01USgAAAAAQAGgBewBCADcAMQA2ADYAMQBGADQALQBBADQARABDAC0ANAAzAEQARgAtAEIAQwAxADYALQAzADkARAAzADMANwBEADEANQBBADkANQB9AAAASW5wdXRCaW4ATWFpbgBSRVNETEwAVW5pcmVzRExMAFBhcGVyU2l6ZQBBNABNZWRpYVR5cGUAU1RBTkRBUkQAT3V0cHV0QmluAEZhY2VVcABKb2JQYWdlT3JkZXIAUmV2ZXJzZQBPcmllbnRhdGlvbgBQT1JUUkFJVABQYWdlT3V0cHV0UXVhbGl0eQBOb3JtYWwAQ29sbGF0ZQBPTgBKb2JOVXBQcmVzZW50YXRpb25EaXJlY3Rpb24AUmlnaHRCb3R0b20AUmVzb2x1dGlvbgBEUEkzMDB4MzAwAENvbG9yTW9kZQBBdXRvU2VsZWN0AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAxAUAAFY0RE0BAAAAAAAAAFZQUEnI0PdVKAAAAKwFAAC4BQAAAAAAAIQFAAAJAAAADAAAALgAAABuAHMAMAAwADAAMAAAAAAAAAAAAAAAAABoAHQAdABwADoALwAvAHMAYwBoAGUAbQBhAHMALgBtAGkAYwByAG8AcwBvAGYAdAAuAGMAbwBtAC8AdwBpAG4AZABvAHcAcwAvADIAMAAxADgALwAwADQALwBwAHIAaQBuAHQAaQBuAGcALwBwAHIAaQBuAHQAcwBjAGgAZQBtAGEAawBlAHkAdwBvAHIAZABzAC8ASQBwAHAAAAC0AAAAcABzAGYAAAAAAAAAAAAAAAAAAAAAAAAAaAB0AHQAcAA6AC8ALwBzAGMAaABlAG0AYQBzAC4AbQBpAGMAcgBvAHMAbwBmAHQALgBjAG8AbQAvAHcAaQBuAGQAbwB3AHMALwAyADAAMAAzAC8AMAA4AC8AcAByAGkAbgB0AGkAbgBnAC8AcAByAGkAbgB0AHMAYwBoAGUAbQBhAGYAcgBhAG0AZQB3AG8AcgBrAAAAAAC0AAAAcABzAGYAMgAAAAAAAAAAAAAAAAAAAAAAaAB0AHQAcAA6AC8ALwBzAGMAaABlAG0AYQBzAC4AbQBpAGMAcgBvAHMAbwBmAHQALgBjAG8AbQAvAHcAaQBuAGQAbwB3AHMALwAyADAAMQAzAC8AMQAyAC8AcAByAGkAbgB0AGkAbgBnAC8AcAByAGkAbgB0AHMAYwBoAGUAbQBhAGYAcgBhAG0AZQB3AG8AcgBrADIAAACwAAAAcABzAGsAAAAAAAAAAAAAAAAAAAAAAAAAaAB0AHQAcAA6AC8ALwBzAGMAaABlAG0AYQBzAC4AbQBpAGMAcgBvAHMAbwBmAHQALgBjAG8AbQAvAHcAaQBuAGQAbwB3AHMALwAyADAAMAAzAC8AMAA4AC8AcAByAGkAbgB0AGkAbgBnAC8AcAByAGkAbgB0AHMAYwBoAGUAbQBhAGsAZQB5AHcAbwByAGQAcwAAALgAAABwAHMAawAxADEAAAAAAAAAAAAAAAAAAABoAHQAdABwADoALwAvAHMAYwBoAGUAbQBhAHMALgBtAGkAYwByAG8AcwBvAGYAdAAuAGMAbwBtAC8AdwBpAG4AZABvAHcAcwAvADIAMAAxADMALwAwADUALwBwAHIAaQBuAHQAaQBuAGcALwBwAHIAaQBuAHQAcwBjAGgAZQBtAGEAawBlAHkAdwBvAHIAZABzAHYAMQAxAAAAAAC4AAAAcABzAGsAMQAyAAAAAAAAAAAAAAAAAAAAaAB0AHQAcAA6AC8ALwBzAGMAaABlAG0AYQBzAC4AbQBpAGMAcgBvAHMAbwBmAHQALgBjAG8AbQAvAHcAaQBuAGQAbwB3AHMALwAyADAAMQAzAC8AMQAyAC8AcAByAGkAbgB0AGkAbgBnAC8AcAByAGkAbgB0AHMAYwBoAGUAbQBhAGsAZQB5AHcAbwByAGQAcwB2ADEAMgAAAAAAaAAAAHgAbQBsAAAAAAAAAAAAAAAAAAAAAAAAAGgAdAB0AHAAOgAvAC8AdwB3AHcALgB3ADMALgBvAHIAZwAvAFgATQBMAC8AMQA5ADkAOAAvAG4AYQBtAGUAcwBwAGEAYwBlAAAAAABgAAAAeABzAGQAAAAAAAAAAAAAAAAAAAAAAAAAaAB0AHQAcAA6AC8ALwB3AHcAdwAuAHcAMwAuAG8AcgBnAC8AMgAwADAAMQAvAFgATQBMAFMAYwBoAGUAbQBhAAAAAABwAAAAeABzAGkAAAAAAAAAAAAAAAAAAAAAAAAAaAB0AHQAcAA6AC8ALwB3AHcAdwAuAHcAMwAuAG8AcgBnAC8AMgAwADAAMQAvAFgATQBMAFMAYwBoAGUAbQBhAC0AaQBuAHMAdABhAG4AYwBlAAAADAAAAAAAAAAMAAAADAAAAAAAAAAMAAAA"}, "customXml/item1.xml": {"base64": "//48AD8AeABtAGwAIAB2AGUAcgBzAGkAbwBuAD0AIgAxAC4AMAAiACAAZQBuAGMAbwBkAGkAbgBnAD0AIgB1AHQAZgAtADEANgAiAD8APgA8AEQAYQB0AGEATQBhAHMAaAB1AHAAIAB4AG0AbABuAHMAPQAiAGgAdAB0AHAAOgAvAC8AcwBjAGgAZQBtAGEAcwAuAG0AaQBjAHIAbwBzAG8AZgB0AC4AYwBvAG0ALwBEAGEAdABhAE0AYQBzAGgAdQBwACIAPgBBAEEAQQBBAEEAQgBJAEQAQQBBAEIAUQBTAHcATQBFAEYAQQBBAEMAQQBBAGcAQQBTAGwAaABLAFUAcwBWAEYAegBEAG0AaQBBAEEAQQBBADkAUQBBAEEAQQBCAEkAQQBIAEEAQgBEAGIAMgA1AG0AYQBXAGMAdgBVAEcARgBqAGEAMgBGAG4AWgBTADUANABiAFcAdwBnAG8AaABnAEEASwBLAEEAVQBBAEEAQQBBAEEAQQBBAEEAQQBBAEEAQQBBAEEAQQBBAEEAQQBBAEEAQQBBAEEAQQBBAEEAQQBBAGgAWQArAHgARABvAEkAdwBHAEkAUgBmAGgAWABTAG4ATABYAFUAaAA1AEsAYwBNAHIAcABLAFEAYQBJAHgAcgBVAHkAbwAwAFEAQwBHADAAVwBOADcATgB3AFUAZgB5AEYAYwBRAG8ANgB1AFoANAA5ADkAMABsAGQALwBmAHIARABiAEsANQBhADQATwBMAEcAcQAzAHUAVABZAG8AaQBUAEYARwBnAGoATwB4AEwAYgBhAG8AVQBUAGUANABjAHgAaQBqAGoAVQBBAGoAWgBpAEUAbwBGAFMAOQBqAFkAWgBMAFkANgBSAGIAVgB6AFEAMABLAEkAOQB4ADcANwBEAGUANwBIAGkAagBCAEsASQAzAEwASwBkADMAdABaAHEAMAA2AEUAMgBsAGcAbgBqAEYAVABvADAAeQByAC8AdAB4AEMASAA0ADIAcwBNAFoAegBpAE8ATQBhAFAATABKAEMAQwByAEIANwBrADIAWAA4ADQAVwA5AHEAUQAvAEoAbQB5AG4AMQBrADIAagA0AG8ATQBMAGkAdwBPAFEAVgBRAEoANQBYACsAQQBQAFUARQBzAEQAQgBCAFEAQQBBAGcAQQBJAEEARQBwAFkAUwBsAEkAUAB5AHUAbQByAHAAQQBBAEEAQQBPAGsAQQBBAEEAQQBUAEEAQgB3AEEAVwAwAE4AdgBiAG4AUgBsAGIAbgBSAGYAVgBIAGwAdwBaAFgATgBkAEwAbgBoAHQAYgBDAEMAaQBHAEEAQQBvAG8AQgBRAEEAQQBBAEEAQQBBAEEAQQBBAEEAQQBBAEEAQQBBAEEAQQBBAEEAQQBBAEEAQQBBAEEAQQBBAEIAdABqAGsAcwBPAHcAagBBAE0AUgBLADgAUwBlAFoAKwA2AHMARQBBAEkATgBXAFUAQgAzAEkAQQBMAFIATQBIADkAaQBPAGEAagB4AGsAWABoAGIAQwB3ADQARQBsAGMAZwBiAFgAZQBJAHAAVwBmAG0AZQBlAGIAegBlAGwAZgBIAFoAQQBmAHgAbwBEAEgAMgAzAGkAbgBZAEYAQwBVAEkAYwBzAGIAZgBlAHQAYwBxAG0ATABpAFIAZQB6AGoAVwAxAGYAVQBaAEsASQBvAGMAZABWAEYAQgB4AHgAdwBPAGkATgBGADAAWgBIAFUAcwBmAEMAQwBYAG4AYwBhAFAAVgBuAE0AKwB4AHgAYQBEAE4AbgBmAGQARQBtADcATABjAG8AZgBHAE8AeQBiAEgAawB1AGMAZgBVAEYAZABuAGEAdgBRADAAcwBMAGkAawBMAEsAKwAxAEcAUQBkAHgAVwBuAE4AegBsAFEASwBtAHgATABqAEkAKwBKAGUAdwBQADMAawBkAHcAdABBAGIAegBkAG4ARQBKAEcAMgBVAGQAaQBGAHgARwBWADUALwBBAFYAQgBMAEEAdwBRAFUAQQBBAEkAQQBDAEEAQgBLAFcARQBwAFMASwBJAHAASAB1AEEANABBAEEAQQBBAFIAQQBBAEEAQQBFAHcAQQBjAEEARQBaAHYAYwBtADEAMQBiAEcARgB6AEwAMQBOAGwAWQAzAFIAcABiADIANAB4AEwAbQAwAGcAbwBoAGcAQQBLAEsAQQBVAEEAQQBBAEEAQQBBAEEAQQBBAEEAQQBBAEEAQQBBAEEAQQBBAEEAQQBBAEEAQQBBAEEAQQBBAEEASwAwADUATgBMAHMAbgBNAHoAMQBNAEkAaAB0AEMARwAxAGcAQgBRAFMAdwBFAEMATABRAEEAVQBBAEEASQBBAEMAQQBCAEsAVwBFAHAAUwB4AFUAWABNAE8AYQBJAEEAQQBBAEQAMQBBAEEAQQBBAEUAZwBBAEEAQQBBAEEAQQBBAEEAQQBBAEEAQQBBAEEAQQBBAEEAQQBBAEEAQQBBAFEAMgA5AHUAWgBtAGwAbgBMADEAQgBoAFkAMgB0AGgAWgAyAFUAdQBlAEcAMQBzAFUARQBzAEIAQQBpADAAQQBGAEEAQQBDAEEAQQBnAEEAUwBsAGgASwBVAGcALwBLADYAYQB1AGsAQQBBAEEAQQA2AFEAQQBBAEEAQgBNAEEAQQBBAEEAQQBBAEEAQQBBAEEAQQBBAEEAQQBBAEEAQQA3AGcAQQBBAEEARgB0AEQAYgAyADUAMABaAFcANQAwAFgAMQBSADUAYwBHAFYAegBYAFMANQA0AGIAVwB4AFEAUwB3AEUAQwBMAFEAQQBVAEEAQQBJAEEAQwBBAEIASwBXAEUAcABTAEsASQBwAEgAdQBBADQAQQBBAEEAQQBSAEEAQQBBAEEARQB3AEEAQQBBAEEAQQBBAEEAQQBBAEEAQQBBAEEAQQBBAEEARABmAEEAUQBBAEEAUgBtADkAeQBiAFgAVgBzAFkAWABNAHYAVQAyAFYAagBkAEcAbAB2AGIAagBFAHUAYgBWAEIATABCAFEAWQBBAEEAQQBBAEEAQQB3AEEARABBAE0ASQBBAEEAQQBBADYAQQBnAEEAQQBBAEEAQQBRAEEAUQBBAEEANwA3AHUALwBQAEQAOQA0AGIAVwB3AGcAZABtAFYAeQBjADIAbAB2AGIAagAwAGkATQBTADQAdwBJAGkAQgBsAGIAbQBOAHYAWgBHAGwAdQBaAHoAMABpAGQAWABSAG0ATABUAGcAaQBQAHoANAA4AFUARwBWAHkAYgBXAGwAegBjADIAbAB2AGIAawB4AHAAYwAzAFEAZwBlAEcAMQBzAGIAbgBNADYAZQBIAE4AcABQAFMASgBvAGQASABSAHcATwBpADgAdgBkADMAZAAzAEwAbgBjAHoATABtADkAeQBaAHkAOAB5AE0ARABBAHgATAAxAGgATgBUAEYATgBqAGEARwBWAHQAWQBTADEAcABiAG4ATgAwAFkAVwA1AGoAWgBTAEkAZwBlAEcAMQBzAGIAbgBNADYAZQBIAE4AawBQAFMASgBvAGQASABSAHcATwBpADgAdgBkADMAZAAzAEwAbgBjAHoATABtADkAeQBaAHkAOAB5AE0ARABBAHgATAAxAGgATgBUAEYATgBqAGEARwBWAHQAWQBTAEkAKwBQAEUATgBoAGIAawBWADIAWQBXAHgAMQBZAFgAUgBsAFIAbgBWADAAZABYAEoAbABVAEcARgBqAGEAMgBGAG4AWgBYAE0AKwBaAG0ARgBzAGMAMgBVADgATAAwAE4AaABiAGsAVgAyAFkAVwB4ADEAWQBYAFIAbABSAG4AVgAwAGQAWABKAGwAVQBHAEYAagBhADIARgBuAFoAWABNACsAUABFAFoAcABjAG0AVgAzAFkAVwB4AHMAUgBXADUAaABZAG0AeABsAFoARAA1ADAAYwBuAFYAbABQAEMAOQBHAGEAWABKAGwAZAAyAEYAcwBiAEUAVgB1AFkAVwBKAHMAWgBXAFEAKwBQAEMAOQBRAFoAWABKAHQAYQBYAE4AegBhAFcAOQB1AFQARwBsAHoAZABEADYAWABBAFEAQQBBAEEAQQBBAEEAQQBIAFUAQgBBAEEARAB2AHUANwA4ADgAUAAzAGgAdABiAEMAQgAyAFoAWABKAHoAYQBXADkAdQBQAFMASQB4AEwAagBBAGkASQBHAFYAdQBZADIAOQBrAGEAVwA1AG4AUABTAEoAMQBkAEcAWQB0AE8AQwBJAC8AUABqAHgATQBiADIATgBoAGIARgBCAGgAWQAyAHQAaABaADIAVgBOAFoAWABSAGgAWgBHAEYAMABZAFUAWgBwAGIARwBVAGcAZQBHADEAcwBiAG4ATQA2AGUASABOAHAAUABTAEoAbwBkAEgAUgB3AE8AaQA4AHYAZAAzAGQAMwBMAG4AYwB6AEwAbQA5AHkAWgB5ADgAeQBNAEQAQQB4AEwAMQBoAE4AVABGAE4AagBhAEcAVgB0AFkAUwAxAHAAYgBuAE4AMABZAFcANQBqAFoAUwBJAGcAZQBHADEAcwBiAG4ATQA2AGUASABOAGsAUABTAEoAbwBkAEgAUgB3AE8AaQA4AHYAZAAzAGQAMwBMAG4AYwB6AEwAbQA5AHkAWgB5ADgAeQBNAEQAQQB4AEwAMQBoAE4AVABGAE4AagBhAEcAVgB0AFkAUwBJACsAUABFAGwAMABaAFcAMQB6AFAAagB4AEoAZABHAFYAdABQAGoAeABKAGQARwBWAHQAVABHADkAagBZAFgAUgBwAGIAMgA0ACsAUABFAGwAMABaAFcAMQBVAGUAWABCAGwAUABrAEYAcwBiAEUAWgB2AGMAbQAxADEAYgBHAEYAegBQAEMAOQBKAGQARwBWAHQAVgBIAGwAdwBaAFQANAA4AFMAWABSAGwAYgBWAEIAaABkAEcAZwBnAEwAegA0ADgATAAwAGwAMABaAFcAMQBNAGIAMgBOAGgAZABHAGwAdgBiAGoANAA4AFUAMwBSAGgAWQBtAHgAbABSAFcANQAwAGMAbQBsAGwAYwB6ADQAOABSAFcANQAwAGMAbgBrAGcAVgBIAGwAdwBaAFQAMABpAFUAbQBWAHMAWQBYAFIAcABiADIANQB6AGEARwBsAHcAYwB5AEkAZwBWAG0ARgBzAGQAVwBVADkASQBuAE4AQgBRAFUARgBCAFEAVQBFADkAUABTAEkAZwBMAHoANAA4AEwAMQBOADAAWQBXAEoAcwBaAFUAVgB1AGQASABKAHAAWgBYAE0AKwBQAEMAOQBKAGQARwBWAHQAUABqAHcAdgBTAFgAUgBsAGIAWABNACsAUABDADkATQBiADIATgBoAGIARgBCAGgAWQAyAHQAaABaADIAVgBOAFoAWABSAGgAWgBHAEYAMABZAFUAWgBwAGIARwBVACsARgBnAEEAQQBBAEYAQgBMAEIAUQBZAEEAQQBBAEEAQQBBAEEAQQBBAEEAQQBBAEEAQQBBAEEAQQBBAEEAQQBBAEEAQQBBAG0AQQBRAEEAQQBBAFEAQQBBAEEATgBDAE0AbgBkADgAQgBGAGQARQBSAGoASABvAEEAdwBFAC8AQwBsACsAcwBCAEEAQQBBAEEASABJAGQASwBPADQAbwB1AFIAawB5AGMAegBzAGUAOQBRAC8ASwBrAFEAUQBBAEEAQQBBAEEAQwBBAEEAQQBBAEEAQQBBAFEAWgBnAEEAQQBBAEEARQBBAEEAQwBBAEEAQQBBAEMARABSAGMAZwBhAG0AYQB5ADMAUgBhAEUAdQBQAGoAZQAyAFoAYwBwADAAdwBzAFkAegBnAE4AMABGADAAcAAwADAAbgBQADAAUwA3AGQATQBsAHYAQQBBAEEAQQBBAEEATwBnAEEAQQBBAEEAQQBJAEEAQQBDAEEAQQBBAEEAQgBwAFUAUABZAFIAMwA2AE8AbQBIAHAAWQBWAFYAZQB0AEoASQBTAEMAegBwADkARABwADAAagBQADUARwBLAG8ASgBWAEEAVQB1AGsASwAvADcAagAxAEEAQQBBAEEARABpADgAcQBhAE4ANgBQAEQAWgAvAG8AdABUAEsAagBOADMAYQBKAGsAUQA2AHgATAB6AFoAMwBZAFMAeQBwAHMAcABNADEAdQBiAHcATwBvAFIANwAwAGkAawBDAGsAeABEAEEAWgB4AHEAZAA5ADQANgBIAGIAUgB4AHkAMgBOAG8AagBlAEcAcABkAEUASQBhAHEAeABmAEIAMABtAFoAMQBwAEQAbgB0AHAAYQBSADkASwBUAFQASQBCAFMASgA5AFMATgBOAFYAdAB4AEkAaAAzAFUAQQBBAEEAQQBCAGgANwBWAGoAbwArAGEAdAByAEIAaAAyAHoAWQBWAEwANQBwACsAbgBJAG0ASQBNAHIAUgA2AEEAdgB6AEsATABqAGYAcQBBADUAMwB6AEIAcQBxAGUAWQBMAHIAZwBVAG4AOQB4AE0ALwBCAE0AUwBjADEAZAB6AEIASgBIAHgAcwAwAEMASABNADUAaQArAHkAdgBVAFkATAB5AGIARQBkAEoAbwB4AGgAPAAvAEQAYQB0AGEATQBhAHMAaAB1AHAAPgA="}, "customXml/itemProps1.xml": "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"no\"?>\r\n<ds:datastoreItem ds:itemID=\"{DD48A6CF-B6FD-4B5B-8000-CD7F7B3DD486}\" xmlns:ds=\"http://schemas.openxmlformats.org/officeDocument/2006/customXml\"><ds:schemaRefs><ds:schemaRef ds:uri=\"http://schemas.microsoft.com/DataMashup\"/></ds:schemaRefs></ds:datastoreItem>", "docProps/core.xml": "<?xml version=\"1.0\" encoding=\"UTF-8\"?><cp:coreProperties xmlns:cp=\"http://schemas.openxmlformats.org/package/2006/metadata/core-properties\"/>", "docProps/app.xml": "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\r\n<Properties xmlns=\"http://schemas.openxmlformats.org/officeDocument/2006/extended-properties\" xmlns:vt=\"http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes\"><Application>Microsoft Excel</Application><DocSecurity>0</DocSecurity><ScaleCrop>false</ScaleCrop><HeadingPairs><vt:vector size=\"2\" baseType=\"variant\"><vt:variant><vt:lpstr>Hojas de c\u00e1lculo</vt:lpstr></vt:variant><vt:variant><vt:i4>1</vt:i4></vt:variant></vt:vector></HeadingPairs><TitlesOfParts><vt:vector size=\"1\" baseType=\"lpstr\"><vt:lpstr>PEDIDO</vt:lpstr></vt:vector></TitlesOfParts><Company></Company><LinksUpToDate>false</LinksUpToDate><SharedDoc>false</SharedDoc><HyperlinksChanged>false</HyperlinksChanged><AppVersion>16.0300</AppVersion></Properties>", "customXml/_rels/item1.xml.rels": "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\r\n<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/customXmlProps\" Target=\"itemProps1.xml\"/></Relationships>"};
;
// ZIP sin compresión para exportar sin conexión ni dependencias externas.
function zipStore(entries){const enc=new TextEncoder(),parts=[],central=[];let offset=0;const u16=(v,n)=>v.setUint16(n[0],n[1],true),u32=(v,n)=>v.setUint32(n[0],n[1]>>>0,true);for(const [name,data]of entries){const n=enc.encode(name),b=typeof data==='string'?enc.encode(data):data;let crc=0xffffffff;for(const byte of b){crc^=byte;for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}crc=(crc^0xffffffff)>>>0;const h=new Uint8Array(30+n.length),v=new DataView(h.buffer);u32(v,[0,0x04034b50]);u16(v,[4,20]);u16(v,[6,0x800]);u32(v,[14,crc]);u32(v,[18,b.length]);u32(v,[22,b.length]);u16(v,[26,n.length]);h.set(n,30);parts.push(h,b);const c=new Uint8Array(46+n.length),w=new DataView(c.buffer);u32(w,[0,0x02014b50]);u16(w,[4,20]);u16(w,[6,20]);u16(w,[8,0x800]);u32(w,[16,crc]);u32(w,[20,b.length]);u32(w,[24,b.length]);u16(w,[28,n.length]);u32(w,[42,offset]);c.set(n,46);central.push(c);offset+=h.length+b.length;}const cs=central.reduce((n,b)=>n+b.length,0),end=new Uint8Array(22),v=new DataView(end.buffer);u32(v,[0,0x06054b50]);u16(v,[8,entries.length]);u16(v,[10,entries.length]);u32(v,[12,cs]);u32(v,[16,offset]);const out=new Uint8Array(offset+cs+22);let pos=0;for(const b of [...parts,...central,end]){out.set(b,pos);pos+=b.length;}return out;}
function buildWorkbook(rows){const keys=['TIPO DE PRENDA','Color','CHICO/A','NOMBRE','Número','Talla','Categoria','Cantidad','OBSERVACIONES'];const xml=s=>String(s??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));let sheet=templateParts['xl/worksheets/sheet1.xml'];const original=sheet.match(/<sheetData>([\s\S]*?)<\/sheetData>/)[1],sourceRows=[...original.matchAll(/<row\b[^>]*r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g)];const first=sourceRows.find(r=>r[1]==='1')[0];let body=first;for(let i=0;i<Math.max(rows.length,5);i++){const rn=i+2,row=rows[i];const cells=row?keys.map((key,j)=>{const addr=String.fromCharCode(65+j)+rn,style=j===0?6:j===7?17:3,val=row[key]??'';return j===7?`<c r="${addr}" s="${style}"><v>${Number(val)}</v></c>`:`<c r="${addr}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xml(val)}</t></is></c>`;}).join(''):'';const notes=(sourceRows.find(r=>Number(r[1])===rn)?.[2]||'').match(/<c\b[^>]*r="(?:K|L|M|N|O|P|Q)\d+"[^>]*(?:\/>|>[\s\S]*?<\/c>)/g)||[];body+=`<row r="${rn}" ht="26.25" customHeight="1">${cells}${notes.join('')}</row>`;}sheet=sheet.replace(/<sheetData>[\s\S]*?<\/sheetData>/,'<sheetData>'+body+'</sheetData>').replace(/<dimension ref="[^"]*"\/>/,`<dimension ref="A1:Q${Math.max(rows.length+1,6)}"/>`);return zipStore(Object.entries(templateParts).map(([name,data])=>[name,name==='xl/worksheets/sheet1.xml'?sheet:typeof data==='string'?data:Uint8Array.from(atob(data.base64),c=>c.charCodeAt(0))]));}
function sortedRows(orders){return orders.flatMap(o=>o.rows).sort((a,b)=>String(a['TIPO DE PRENDA']).localeCompare(String(b['TIPO DE PRENDA']),'es')||String(a.Color).localeCompare(String(b.Color),'es')||sizes.indexOf(a.Talla)-sizes.indexOf(b.Talla));}
;
// Solo configuración pública. Las contraseñas y los tokens no se persisten.
const clubAuthConfig={url:'https://dfwnzfznhnkcqrdcydnx.supabase.co',key:'sb_publishable_U3568BhgdgCt7ysDU5l1CA_1CenKkjU'};
let clubSession=null,clubExpiryTimer=null;
async function clubRequest(path,{token,body,method='POST'}={}){const headers={'apikey':clubAuthConfig.key,'Content-Type':'application/json'};if(token)headers.Authorization='Bearer '+token;const response=await fetch(clubAuthConfig.url+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(20000)});let data=null;if(response.status!==204){try{data=await response.json();}catch{}}return {ok:response.ok,status:response.status,data};}
async function revokeClubToken(token){if(!token)return true;try{return (await clubRequest('/auth/v1/logout?scope=local',{token})).ok;}catch{return false;}}
function clearClubSession(){if(typeof clearMemberValidation==='function')clearMemberValidation();if(typeof clearCloudUI==='function')clearCloudUI();clubSession=null;$('#cloudHeader').hidden=true;clearTimeout(clubExpiryTimer);$('#realClubState').hidden=true;$('#clubLoginForm').hidden=false;$('#clubLoginForm').reset();$('#realClubButton').textContent='Acceso del club';}
$('#realClubButton').onclick=()=>{$('#loginStatus').textContent='';$('#clubAuth').showModal();};
$('#clubLoginForm').onsubmit=async e=>{e.preventDefault();const form=e.target,submit=form.querySelector('button[type=submit]'),status=$('#loginStatus');submit.disabled=true;status.textContent='Comprobando acceso…';let candidateToken=null;try{const email=form.elements.email.value.trim(),password=form.elements.password.value;const result=await clubRequest('/auth/v1/token?grant_type=password',{body:{email,password}});form.elements.password.value='';if(!result.ok||!result.data?.access_token){status.textContent=result.status===429?'Demasiados intentos. Espera antes de volver a probar.':'No se ha podido iniciar sesión. Revisa el correo, la contraseña y la confirmación del usuario.';return;}candidateToken=result.data.access_token;const permission=await clubRequest('/rest/v1/rpc/bm_pinto_is_admin',{token:candidateToken,body:{}});if(!permission.ok){status.textContent='La comprobación del administrador no está disponible. Ejecuta primero el SQL 02 en Supabase.';return;}if(permission.data!==true){status.textContent='Esta cuenta no tiene permisos de administrador del club.';return;}clubSession={accessToken:candidateToken,userId:result.data.user.id};candidateToken=null;$('#cloudHeader').hidden=false;$('#clubLoginForm').hidden=true;$('#realClubState').hidden=false;$('#realClubEmail').textContent=result.data.user.email;$('#realClubButton').textContent='Club · Sesión iniciada';status.textContent='Acceso verificado por Supabase.';clubExpiryTimer=setTimeout(()=>{clearClubSession();status.textContent='La sesión ha caducado. Vuelve a identificarte.';},Math.max(0,(result.data.expires_in||3600)*1000-30000));}catch{form.elements.password.value='';status.textContent='No se ha podido conectar con Supabase. Comprueba tu conexión y vuelve a intentarlo.';}finally{if(candidateToken)await revokeClubToken(candidateToken);submit.disabled=false;}};
$('#clubLogout').onclick=async()=>{const token=clubSession?.accessToken;clearClubSession();$('#loginStatus').textContent=(await revokeClubToken(token))?'Sesión cerrada.':'Sesión eliminada de esta página. No se ha podido confirmar el cierre en Supabase; el acceso emitido caducará según su duración.';};
;
let cloudPanel=null,cloudPending=null,cloudPanelGeneration=0,cloudExported=null;
function requireClubToken(){if(!clubSession?.accessToken)throw Error('Inicia sesión con la cuenta del club.');return clubSession.accessToken;}
async function cloudRpc(name,body={}){const token=requireClubToken();const r=await clubRequest('/rest/v1/rpc/'+name,{token,body});if(clubSession?.accessToken!==token)throw Error('La sesión ha terminado.');if(!r.ok){if(r.status===401){clearClubSession();throw Error('La sesión ha caducado.');}throw Error(r.data?.message||'No se ha completado la operación en Supabase.');}return r.data;}
async function uploadPrivate(bucket,path,file,token=requireClubToken()){const r=await fetch(clubAuthConfig.url+'/storage/v1/object/'+bucket+'/'+path,{method:'POST',headers:{apikey:clubAuthConfig.key,Authorization:'Bearer '+token,'Content-Type':file.type,'x-upsert':'false'},body:file,signal:AbortSignal.timeout(60000)});if(!r.ok)throw Error('No se pudo subir el archivo privado. El pedido se conserva.');}
async function viewPrivate(bucket,path){const token=requireClubToken();const r=await clubRequest('/storage/v1/object/sign/'+bucket+'/'+path,{token,body:{expiresIn:60}});if(!r.ok||!r.data?.signedURL)throw Error('No se pudo generar el enlace privado.');const u=new URL(r.data.signedURL.startsWith('/storage/v1/')?clubAuthConfig.url+r.data.signedURL:clubAuthConfig.url+'/storage/v1/'+r.data.signedURL.replace(/^\/+/,''));if(u.origin!==clubAuthConfig.url)throw Error('Enlace inesperado.');const res=await fetch(u.href);if(!res.ok)throw Error('No se pudo descargar el archivo.');const blob=await res.blob(),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=path.split('/').pop();a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
async function attachCloudReceipt(orderId,file){const extension={'application/pdf':'pdf','image/jpeg':'jpg','image/png':'png'}[file.type],path=orderId+'/'+crypto.randomUUID()+'.'+extension;await uploadPrivate('bm-pinto-justificantes',path,file);await cloudRpc('bm_pinto_register_test_receipt',{order_id:orderId,object_path:path});}
function toExcelRow(order,l){return {'TIPO DE PRENDA':l.garment,Color:l.color,'CHICO/A':l.model,NOMBRE:l.printed_name,'Número':l.printed_number,Talla:l.size,Categoria:l.category,Cantidad:l.quantity,OBSERVACIONES:[order.recipient,l.notes].filter(Boolean).join(' · ')};}
function cloudRows(orders){return sortedRows(orders.map(o=>({rows:o.lines.map(l=>toExcelRow(o,l))})));}
function cloudDownload(orders,id){const blob=new Blob([buildWorkbook(cloudRows(orders))],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='BMPINTO_LOTE_'+id+'.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function clearCloudUI(){cloudPanelGeneration++;cloudPanel=null;cloudExported=null;window.StoreBank?.reset();$('#cloudOrdersList').replaceChildren();$('#cloudArchives').replaceChildren();$('#cloudSummary').textContent='';$('#cloudMessage').textContent='';$('#cloudPanel').close();}
async function refreshCloudPanel(){const generation=++cloudPanelGeneration;$('#cloudMessage').textContent='Cargando…';try{const data=await cloudRpc('bm_pinto_test_panel');if(generation!==cloudPanelGeneration)return;cloudPanel=data;paintCloudPanel();$('#cloudMessage').textContent='';}catch(e){if(generation===cloudPanelGeneration)$('#cloudMessage').textContent=e.message;}}
function cloudPaid(){return (cloudPanel?.orders||[]).filter(o=>o.payment_status==='confirmed'&&o.batch_id===cloudPanel.batch?.id);}
function paintCloudPanel(){window.StoreBank?.refresh();const p=cloudPanel,paid=cloudPaid();$('#cloudSummary').textContent=(p.batch?.is_test?'Lote de prueba ':'Lote ')+(p.batch?.id||'—')+' · '+paid.length+' pedidos pagados · '+money(paid.reduce((n,o)=>n+o.total_cents,0)/100);$('#cloudExport').disabled=!paid.length;$('#cloudClose').disabled=!paid.length;$('#cloudOrdersList').innerHTML=p.orders.length?p.orders.map(o=>`<article class="cartrow"><strong>${esc(o.reference)}</strong>${o.transfer_reference?'<p>Concepto de transferencia '+esc(o.transfer_reference)+'</p>':''}<p>${esc(o.recipient)} · ${money(o.total_cents/100)}</p><p class="muted">${esc(o.email)} · ${esc(o.phone)}<br>${o.payment_status==='confirmed'?'Pago confirmado':o.payment_status==='receipt_received'?'En revisión por el club':'Pendiente de justificante'} · ${o.tariff==='member'?'Tarifa de socio':'Tarifa general'}</p><details><summary>Ver prendas</summary>${o.lines.map(l=>`<p class="muted">${esc(l.garment)} · ${esc(l.size)} · ${l.quantity} ud.<br>Nombre impreso: ${esc(l.printed_name||'sin nombre')} · Número: ${esc(l.printed_number||'sin número')}<br>Observaciones: ${esc([o.recipient,l.notes].filter(Boolean).join(' · '))}</p>`).join('')}</details>${o.receipts.map((r,i)=>`<button data-cloud-receipt="${esc(r.object_path)}">Descargar justificante ${i+1}</button>`).join('')}${o.payment_status!=='confirmed'?`<label>Adjuntar justificante<input type="file" accept="application/pdf,image/jpeg,image/png" data-cloud-upload="${o.id}"></label><button data-cloud-paid="${o.id}">Confirmar ingreso</button>`:''}</article>`).join(''):'<p class="empty">No hay pedidos en Supabase. Guarda un pedido desde el enlace de invitado o desde el catálogo con la sesión del club iniciada.</p>';$('#cloudArchives').innerHTML=p.archives.length?p.archives.map(a=>`<p>Lote${a.is_test?' de prueba':''} ${a.id} · ${new Date(a.sent_at).toLocaleDateString('es-ES')} · ${(a.snapshot||[]).length} pedidos <button data-cloud-archive="${esc(a.excel_object_path)}">Descargar Excel archivado</button></p>`).join(''):'<p class="muted">Todavía no hay lotes archivados.</p>';}
$('#cloudOpen').onclick=()=>{$('#clubAuth').close();$('#cloudPanel').showModal();refreshCloudPanel();};
$('#cloudHeader').onclick=$('#cloudOpen').onclick;
$('#cloudRefresh').onclick=refreshCloudPanel;
$('#cloudOrdersList').onclick=async e=>{const b=e.target.closest('button');if(!b)return;b.disabled=true;try{if(b.dataset.cloudPaid){await cloudRpc('bm_pinto_confirm_test_payment',{order_id:b.dataset.cloudPaid});await refreshCloudPanel();}else if(b.dataset.cloudReceipt){await viewPrivate('bm-pinto-justificantes',b.dataset.cloudReceipt);}}catch(err){$('#cloudMessage').textContent=err.message;}finally{b.disabled=false;}};
$('#cloudOrdersList').onchange=async e=>{const id=e.target.dataset.cloudUpload,file=e.target.files?.[0];if(!id||!file)return;e.target.disabled=true;try{await attachCloudReceipt(id,await window.ClubReceipts.prepare(file,10));await refreshCloudPanel();}catch(err){$('#cloudMessage').textContent=err.message;}finally{e.target.disabled=false;e.target.value='';}};
$('#cloudArchives').onclick=async e=>{const path=e.target.dataset.cloudArchive;if(!path)return;try{await viewPrivate('bm-pinto-lotes',path);}catch(err){$('#cloudMessage').textContent=err.message;}};
$('#cloudExport').onclick=()=>{try{requireClubToken();cloudExported={batchId:cloudPanel.batch.id,orders:structuredClone(cloudPaid())};cloudDownload(cloudExported.orders,cloudExported.batchId);}catch(e){$('#cloudMessage').textContent=e.message;}};
$('#cloudClose').onclick=async()=>{if(!cloudPaid().length)return;if(!cloudExported||cloudExported.batchId!==cloudPanel.batch.id){$('#cloudMessage').textContent='Descarga primero el Excel que vas a enviar.';return;}if(!confirm('¿Has enviado el Excel de este lote? Se archivará el lote en Supabase. Los pendientes de pago se conservarán.'))return;const b=$('#cloudClose');b.disabled=true;try{const paid=cloudExported.orders,id=cloudExported.batchId;if(!paid.length)throw Error('El lote está vacío.');const path=id+'/'+crypto.randomUUID()+'.xlsx',blob=new Blob([buildWorkbook(cloudRows(paid))],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});await uploadPrivate('bm-pinto-lotes',path,blob);await cloudRpc('bm_pinto_close_test_batch',{batch_id:id,expected_order_ids:paid.map(o=>o.id),excel_path:path});cloudExported=null;await refreshCloudPanel();$('#cloudMessage').textContent='Lote archivado. Se ha abierto el siguiente; los pendientes de pago se conservan.';}catch(e){$('#cloudMessage').textContent=e.message;}finally{b.disabled=!cloudPaid().length;}};
// Sustituye el envío local solo cuando el administrador ha iniciado sesión.

let pendingGuestReceipt = null;
syncCart();
window.addEventListener('pageshow',syncCart);
window.addEventListener('storage',e=>{if(e.key===cartKey||e.key===null)syncCart()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)syncCart()});
let checkoutLive = false;
let checkoutPrepared = false;
let checkoutBuyer = null;
async function checkoutSession() {
  const auth = window.ClubAuth;
  if (!auth) throw Error('Carga de cuenta incompleta. Actualiza la página.');
  const expected = auth.current()?.user?.id || historyUser?.id;
  const session = await auth.getSession();
  if ((expected && session?.user?.id !== expected) || (session && (!session.user?.id || !session.access_token))) {
    throw Error('La sesión ha cambiado. Vuelve a abrir el carrito.');
  }
  return session;
}
let checkoutPreparation = 0;

function isPublishedStore() {
  return ['https://andresservant9.github.io', 'https://tienda-bm-pinto.pages.dev'].includes(location.origin);
}

let checkoutCooldown = 0;
let checkoutTimer;
function waitForCheckout(version) {
  const status = $('#status');
  const remaining = Math.ceil((checkoutCooldown - Date.now()) / 1000);
  if(version !== checkoutPreparation || !$('#checkout').open) return;
  status.hidden = false;
  if(remaining > 0) {
    status.textContent = 'Puedes volver a intentarlo en ' + remaining + ' s. Tu carrito se conserva.';
    checkoutTimer = setTimeout(()=>waitForCheckout(version),1000);
    return;
  }
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.textContent = 'Reintentar pedido';
  retry.onclick = ()=>{ status.hidden=true; retry.remove(); void prepareCheckout(); };
  status.replaceChildren(retry);
}
async function prepareCheckout() {
  clearTimeout(checkoutTimer);
  const version = ++checkoutPreparation;
  const button = $('#checkoutSubmit');
  checkoutPrepared = false;
  button.disabled = true;
  $('#checkoutTransfer').hidden = true;
  if (checkoutCooldown > Date.now()) return waitForCheckout(version);
  try {
    const result = await clubRequest('/rest/v1/rpc/bm_pinto_checkout_live', {body:{}});
    if (version !== checkoutPreparation) return;
    if (!result.ok || typeof result.data !== 'boolean') throw Error('No se ha podido consultar el modo de compra.');
    checkoutLive = result.data;
    updateGuestCheckoutMode();
    updateCheckoutTariff();
    if (checkoutLive) {
      if (!isPublishedStore()) throw Error('Abre la tienda publicada para pagar por transferencia.');
      const code = pendingGuestReceipt?.receiptCode || await getGuestCheckoutCode();
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code));
      if (version !== checkoutPreparation) return;
      $('#transferReference').textContent = pendingGuestReceipt?.bankRef || paymentReference || 'BMP-' + [...new Uint8Array(digest).slice(0, 8)]
        .map(byte => byte.toString(16).padStart(2, '0')).join('').toUpperCase();
      $('#checkoutTransfer').hidden = false;
    }
    const buyer = await checkoutSession();
    const contact = await loadCheckoutContact(buyer);
    if (version !== checkoutPreparation) return;
    checkoutBuyer = buyer?.user.id || null;
    fillCheckoutContact(contact);
    checkoutPrepared = true;
  } catch (error) {
    if (version !== checkoutPreparation) return;
    if (error.retryAfter) {
      checkoutCooldown = Date.now()+error.retryAfter*1000;
      return waitForCheckout(version);
    }
    $('#status').hidden = false;
    $('#status').textContent = error.message;
  } finally {
    if (version === checkoutPreparation) button.disabled = !checkoutPrepared;
  }
}
$('#checkoutForm').onsubmit = async event => {
  event.preventDefault();
  if (cartBusy || !checkoutPrepared || (!basket.length && !pendingGuestReceipt)) return;
  const form = event.currentTarget;
  const button = form.querySelector('button[type=submit],button.primary');
  const status = $('#status');
  const guest = checkoutLive || Boolean(pendingGuestReceipt) || !clubSession;
  let file = form.querySelector('input[type=file]').files[0];
  button.disabled = true;
  status.hidden = false;
  cartBusy=true;
  status.textContent = 'Guardando pedido…';
  try {
    if (guest && !file) throw Error('Selecciona el justificante para enviar el pedido.');
    if (guest && !isPublishedStore()) {
      throw Error('Abre la tienda publicada para subir el justificante.');
    }
    if (file) file = await window.ClubReceipts.prepare(file,10);
    let result = pendingGuestReceipt;
    if (!result) {
      const fields = new FormData(form);
      const identifier = currentMemberIdentifier();
      const body = {
        recipient: String(fields.get('recipient')).trim(),
        email: fields.get('email'),
        phone: fields.get('phone'),
        member: Boolean(identifier),
        member_dni: identifier,
        items: structuredClone(basket),
        checkout_live: checkoutLive,
        transfer_reference: checkoutLive ? $('#transferReference').textContent : null,
        expected_total_cents: Math.round(basket.reduce((sum, item) =>
          sum + products[item.id][identifier ? 2 : 3] * Number(item.data.qty), 0) * 100),
      };
      const fingerprint = JSON.stringify(body);
      if (cloudPending?.fingerprint !== fingerprint) cloudPending = {fingerprint, key: crypto.randomUUID()};
      const payload = {...body, key: cloudPending.key};
      result = guest
        ? await submitGuestTestOrder(payload)
        : await cloudRpc('bm_pinto_create_test_order', {payload});
      if (guest) pendingGuestReceipt = result;
      // El pedido ya existe aunque el justificante pueda necesitar otro intento.
      try{if(localStorage.getItem(cartKey)===cartSnapshot)localStorage.removeItem(cartKey)}catch{}
    }
    let receiptMessage = '';
    if (file) {
      try {
        if (guest) {
          const receipt = await guestReceiptRequest(file, result.receiptCode);
          if (!receipt.received) throw Error('La subida no se ha confirmado.');
        } else {
          await attachCloudReceipt(result.id, file);
        }
        receiptMessage = ' Justificante recibido.';
      } catch (error) {
        if (guest) {
          try {
            const receipt = await guestReceiptRequest(undefined, result.receiptCode);
            if (receipt.received) receiptMessage = ' Justificante recibido.';
          } catch {}
          if (!receiptMessage) {
            button.textContent = 'Reintentar subida del justificante';
            status.textContent = 'Pedido ' + result.reference + ' guardado. No se pudo subir el justificante. Reintenta aquí o desde Mis pedidos con el correo de la compra. No repitas la transferencia.';
            return;
          }
        } else {
          receiptMessage = ' Puedes volver a adjuntar el justificante desde Mis pedidos. ' + error.message;
        }
      }
    }
    pendingGuestReceipt = null;
    basket.length = 0;
    cartSnapshot=null;
    cartInMemory=false;
    scheduleCartExpiry(0);
    refreshCount();
    cloudPending = null;
    form.reset();
    clearMemberValidation();
    $('#checkoutTariff').textContent = '';
    updateGuestCheckoutMode();
    status.textContent = 'Pedido recibido. Referencia ' + result.reference + '. Total ' + money(result.total_cents / 100) + '.' + receiptMessage + (checkoutLive ? ' El club revisará el pago.' : '');
  } catch (error) {
    status.textContent = error.message;
  } finally {
    cartBusy=false;
    syncCart();
    button.disabled = false;
  }
};
;
// Consulta privada, solo para la cuenta del club durante las pruebas.
let validatedMemberId='',memberCheckVersion=0;
function normalizeMemberId(value){return String(value||'').replace(/[\s.-]/g,'').toUpperCase();}
function clearMemberValidation(){memberCheckVersion++;validatedMemberId='';$('#member').checked=false;$('#memberIdentifier').value='';$('#memberLookupStatus').textContent='';}
function currentMemberIdentifier(){
  const entered=normalizeMemberId($('#memberIdentifier').value);
  return $('#requestMemberDiscount').checked && entered===validatedMemberId ? validatedMemberId : '';
}
function updateCheckoutTariff(){
  updateMembershipCart();
  const member=$('#member').checked;
  const amount=basket.reduce((sum,item)=>sum+products[item.id][member?2:3]*Number(item.data.qty),0);
  $('#checkoutTariff').textContent=(member?'Tarifa de socio':'Tarifa general')+' · Total: '+money(amount);
}
function updateMembershipCart() {
  const requested = $('#requestMemberDiscount').checked;
  $('#memberLookup').hidden = false;
  $('#memberLookupFields').hidden = !requested;
  $('#memberCartHint').hidden = false;
  $('#member').checked = Boolean(currentMemberIdentifier());
}
document.addEventListener('DOMContentLoaded',()=>{
  window.ClubAuth?.subscribe(session=>{
    if (!$('#checkout').open || checkoutBuyer === (session?.user?.id || null)) return;
    clearMemberValidation();
    $('#requestMemberDiscount').checked=false;
    updateCheckoutTariff();
    if (checkoutBuyer) {
      ++checkoutPreparation;
      $('#checkout').close();
      return;
    }
    // El invitado ha iniciado sesión desde el carrito. Reutiliza la referencia.
    void prepareCheckout();
  });
});
$('#requestMemberDiscount').onchange=()=>{
  if ($('#requestMemberDiscount').checked && !window.ClubAuth?.current()?.access_token) {
    $('#requestMemberDiscount').checked=false;
    clearMemberValidation();
    updateCheckoutTariff();
    window.ClubAccount?.open();
    return;
  }
  clearMemberValidation();
  updateCheckoutTariff();
  if (!$('#memberLookupFields').hidden) $('#memberIdentifier').focus();
};
$('#memberIdentifier').oninput=()=>{memberCheckVersion++;validatedMemberId='';$('#member').checked=false;$('#memberLookupStatus').textContent='Comprueba el identificador para aplicar la tarifa de socio.';updateCheckoutTariff();};
$('#checkMember').onclick=async()=>{const identifier=normalizeMemberId($('#memberIdentifier').value),version=++memberCheckVersion;validatedMemberId='';$('#member').checked=false;updateCheckoutTariff();if(!/^(?:[0-9]{8}|[XYZ][0-9]{7})[A-Z]$/.test(identifier)){$('#memberLookupStatus').textContent='Introduce un DNI o NIE completo, incluida la letra.';return;}const button=$('#checkMember');button.disabled=true;$('#memberLookupStatus').textContent='Comprobando temporada 2026/2027…';try{const match=await checkOrderMembership(identifier);if(version!==memberCheckVersion)return;validatedMemberId=match===true?identifier:'';$('#member').checked=match===true;$('#memberLookupStatus').textContent=match===true?'Socio 2026/2027 validado. Se aplica la tarifa de socio.':'No se ha podido validar el descuento con esta cuenta. Se mantiene la tarifa general.';updateCheckoutTariff();}catch(e){if(version===memberCheckVersion)$('#memberLookupStatus').textContent=e.message;}finally{button.disabled=false;}};
;
const guestTestCode = new URLSearchParams(location.hash.slice(1)).get('prueba') || '';
let guestCheckoutCode = '';
let paymentReference = '';
let guestCheckoutRequest;
async function getGuestCheckoutCode() {
  if (hasGuestTestLink()) return guestTestCode;
  if (guestCheckoutCode) return guestCheckoutCode;
  guestCheckoutRequest ??= (async () => {
    const session = await checkoutSession();
    const response = await fetch('/api/iniciar-pedido', {
      method:'POST',credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(15000),
      headers:{'X-Pinto-Checkout':'1',...(session ? {Authorization:'Bearer '+session.access_token} : {})}
    });
    if(response.status===429) throw Object.assign(Error('Espera antes de reintentar el pedido.'),{
      retryAfter:Math.max(1,Math.min(60,Number(response.headers.get('Retry-After'))||60))
    });
    if(response.status===401) throw Error('Vuelve a iniciar sesión para continuar con el pedido.');
    const code = response.ok ? await response.json().catch(()=>null) : null;
    if(typeof code!=='string' || !/^[a-f0-9]{64}$/.test(code))
      throw Error('No se pudo iniciar el pedido. Tu carrito se conserva. Vuelve a abrirlo para reintentar.');
    const ref = response.headers.get('X-Pinto-Payment');
    paymentReference = /^T-\d{6,19}$/.test(ref) ? ref : '';
    return guestCheckoutCode = code;
  })().finally(() => { guestCheckoutRequest = undefined; });
  return guestCheckoutRequest;
}

function hasGuestTestLink() {
  return /^[a-f0-9]{64}$/.test(guestTestCode);
}

async function guestTestRpc(name, body, token) {
  const result = await clubRequest('/rest/v1/rpc/' + name, {
    token,
    body: { ...body, link_code: await getGuestCheckoutCode() }
  });
  if (!result.ok) throw Error(result.data?.message || 'No se pudo completar el pedido.');
  return result.data;
}

async function checkOrderMembership(identifier) {
  const session = await checkoutSession();
  if (!session?.access_token) throw Error('Inicia sesión con el correo vinculado al socio.');
  if (clubSession && !checkoutLive) {
    const mode = await clubRequest('/rest/v1/rpc/bm_pinto_checkout_live', {body:{}});
    if (!mode.ok || typeof mode.data !== 'boolean') throw Error('No se pudo comprobar el modo de compra.');
    if (!mode.data) return cloudRpc('bm_pinto_check_test_member', {identifier});
  }
  return guestTestRpc('bm_pinto_guest_test_member', { identifier }, session.access_token);
}

async function submitGuestTestOrder(payload) {
  const code = await getGuestCheckoutCode();
  const session = await checkoutSession();
  if ((session?.user.id || null) !== checkoutBuyer) throw Error('La cuenta ha cambiado. Vuelve a abrir el carrito.');
  const result = await guestTestRpc(session ? 'bm_pinto_create_account_order_232' : 'bm_pinto_create_guest_test_order',
    { payload }, session?.access_token);
  guestCheckoutCode = '';
  return {...result, receiptCode: code, bankRef: payload.transfer_reference};
}

clubRequest('/rest/v1/rpc/bm_pinto_checkout_live', {body:{}}).then(result => {
  if (result.ok && result.data === true) {
    document.querySelectorAll('#storeNotice, #storeFooterText').forEach(element => {
      element.textContent = 'Club Balonmano Pinto · Recogida en el pabellón Sandra Aguilar';
    });
  }
}).catch(() => {});

function updateGuestCheckoutMode() {
  const guest = checkoutLive || !clubSession;
  $('#checkoutTitle').textContent = checkoutLive ? 'Tramitar pedido' : 'Pedido de prueba';
  $('#checkoutSubmit').textContent = pendingGuestReceipt ? 'Reintentar subida del justificante' :
    checkoutLive ? 'Confirmar pedido con obligación de pago' : 'Guardar pedido de prueba';
  $('#guestCheckoutNotice').textContent = checkoutLive
    ? 'Adjunta el justificante de la transferencia para enviar el pedido.'
    : 'Compra de prueba. Usa datos ficticios y adjunta un archivo de prueba.';
  $('#guestCheckoutNotice').hidden = !guest;
  $('#checkoutReceipt').hidden = false;
  $('#checkoutReceipt input').required = guest;
  $('#checkoutReceiptLabel').textContent = guest
    ? 'Justificante obligatorio (PDF hasta 10 MB · JPG o PNG hasta 15 MB, con reducción automática a 10 MB como máximo)'
    : 'Justificante opcional (PDF hasta 10 MB · JPG o PNG hasta 15 MB, con reducción automática a 10 MB como máximo)';
  $('#checkoutModeNotice').hidden = guest;
}
;
async function guestReceiptRequest(file, code) {
  const endpoint = clubAuthConfig.url + '/functions/v1/justificante-invitado';
  const headers = { apikey: clubAuthConfig.key, 'x-guest-link': code };
  if (file) headers['Content-Type'] = file.type;
  const response = await fetch(endpoint + (file ? '' : '?action=status'), {
    method: 'POST', headers, body: file, signal: AbortSignal.timeout(60000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Error(data.message || 'No se pudo consultar el justificante.');
  return data;
}
;
let historyEmail = '', historyToken = '', historyCursor = null;
let historyUser = null;

function fillCheckoutContact(contact) {
  const fields = $('#checkoutForm').elements;
  for (const name of ['recipient', 'email', 'phone']) {
    const field = fields[name];
    if (field.readOnly) field.value = '';
    const value = contact?.[name];
    if (value) field.value = value;
    field.readOnly = Boolean(value);
    if (value) field.setCustomValidity('');
  }
}

async function loadCheckoutContact(buyer) {
  const token = buyer?.access_token;
  if (!token) return null;
  const metadata = buyer.user.user_metadata;
  const contact = {
    email: buyer.user.email || '',
    recipient: metadata?.full_name?.trim() || metadata?.store_name || '',
    phone: metadata?.phone?.trim() || metadata?.store_phone || '',
  };
  if (!contact.recipient || !contact.phone) {
    try {
      const result = await clubRequest('/rest/v1/rpc/bm_pinto_my_checkout_contact', {token, body:{}});
      if (result.ok && result.data) {
        contact.email ||= result.data.email;
        contact.recipient ||= result.data.recipient;
        contact.phone ||= result.data.phone;
      }
    } catch {
      // A network error still allows the customer to enter missing details.
    }
  }
  return buyer.user.id === window.ClubAuth.current()?.user?.id ? contact : null;
}
const historyStatus = $('#historyStatus');
const historyList = $('#historyOrders');
const historyEmailForm = $('#historyEmailForm');
const historyCodeForm = $('#historyCodeForm');
const historyMore = $('#historyMore');
const historyLogout = $('#historyLogout');
const historyDate = new Intl.DateTimeFormat('es-ES', {dateStyle:'medium', timeStyle:'short', timeZone:'Europe/Madrid'});

const historySearch = $('#historySearch');
function filterOrderHistory() {
  const query = historySearch.value.trim().toLowerCase();
  const rows = [...historyList.children];
  for (const row of rows) row.hidden = !row.dataset.reference.toLowerCase().includes(query);
  $('#historySearchLabel').hidden = !rows.length;
  $('#historyNoMatch').hidden = !rows.length || rows.some(row => !row.hidden);
}
historySearch.oninput = filterOrderHistory;
function showStoreSection() {
  const showHistory = location.hash === '#mis-pedidos';
  document.querySelector('main').hidden = showHistory;
  $('#myOrders').hidden = !showHistory;
  if (showHistory) {
    $('#myOrders').scrollIntoView();
    if (historyToken) loadOrderHistory(true).catch(error => { historyStatus.textContent = error.message; });
  }
  else if (location.hash === '#catalogo') $('#catalogo').scrollIntoView();
}
$('#myOrdersButton').onclick = () => { location.hash = 'mis-pedidos'; };
window.addEventListener('hashchange', showStoreSection);
showStoreSection();
function clearOrderHistory() {
  historyEmail = '';
  historyToken = '';
  historyUser = null;
  fillCheckoutContact(null);
  historyCursor = null;
  historyList.replaceChildren();
  historySearch.value = "";
  filterOrderHistory();
  historyStatus.textContent = '';
  historyEmailForm.reset();
  setHistoryRegistration(false);
  pendingHistoryIdentifier = '';
  verifiedHistorySession = null;
  historyCodeForm.reset();
  historyEmailForm.hidden = false;
  historyCodeForm.hidden = historyMore.hidden = historyLogout.hidden = true;
}

function orderReceiptForm(order, summary, caption) {
  const box = document.createElement('details');
  const action = document.createElement('summary');
  action.textContent = 'Adjuntar justificante';
  const notice = document.createElement('p');
  notice.textContent = 'Si ya hiciste la transferencia, no la repitas. Adjunta el justificante al pedido original.';
  const label = document.createElement('label');
  label.textContent = 'Justificante en PDF, JPG o PNG (máximo 10 MB)';
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'application/pdf,image/jpeg,image/png';
  label.append(input);
  const send = document.createElement('button');
  send.type = 'button';
  send.textContent = 'Enviar justificante';
  send.disabled = true;
  const message = document.createElement('p');
  message.setAttribute('role','status');
  input.onchange = () => {send.disabled = !input.files.length; message.textContent = '';};
  let uploaded = null;
  send.onclick = async () => {
    const file = input.files[0], token = historyToken;
    if (!token || !file || send.disabled) return;
    send.disabled = input.disabled = true;
    message.textContent = 'Enviando justificante…';
    try {
      if (uploaded?.file !== file) {
        const ready = await window.ClubReceipts.prepare(file,10);
        if (!box.isConnected || token !== historyToken) return;
        const ext = {'application/pdf':'pdf','image/jpeg':'jpg','image/png':'png'}[ready.type];
        if (!ext) throw Error();
        const path = order.order_id + '/' + crypto.randomUUID() + '.' + ext;
        await uploadPrivate('bm-pinto-justificantes',path,ready,token);
        uploaded = {file,path};
      }
      if (!box.isConnected || token !== historyToken) return;
      const result = await clubRequest('/rest/v1/rpc/bm_pinto_attach_order_272',
        {token,body:{p_order:order.order_id,p_path:uploaded.path}});
      if (!box.isConnected || token !== historyToken) return;
      if (!result.ok) throw Error();
      order.payment_status = 'receipt_received';
      summary.textContent = caption + ' · En revisión por el club';
      message.textContent = 'Justificante recibido. El club comprobará el ingreso.';
      box.replaceWith(message);
    } catch {
      message.textContent = 'No se ha podido confirmar la entrega. Revisa el formato y el tamaño, actualiza Mis pedidos y vuelve a intentarlo si sigue pendiente.';
    } finally {
      input.disabled = send.disabled = false;
    }
  };
  box.append(action,notice,label,send,message);
  return box;
}

let historyRequestVersion = 0;
async function loadOrderHistory(refresh = false) {
  const requestVersion = ++historyRequestVersion;
  const token = historyToken;
  const body = !refresh && historyCursor ? {before_date: historyCursor.created_at, before_id: historyCursor.order_id} : {};
  historyMore.disabled = true;
  try {
    const result = await clubRequest('/rest/v1/rpc/bm_pinto_my_orders', {token, body});
    if (token !== historyToken || requestVersion !== historyRequestVersion) return;
    if (result.status === 401) {
      clearOrderHistory();
      throw Error('La sesión ha caducado. Solicita otro código.');
    }
    if (!result.ok || !Array.isArray(result.data)) throw Error('No se han podido cargar los pedidos.');
    if (refresh) {
      historyList.replaceChildren();
      historyCursor = null;
    }
    const page = result.data.slice(0, 20);
    const states = {awaiting_transfer:'Pendiente de justificante',receipt_received:'En revisión por el club',confirmed:'Pago confirmado'};
    for (const order of page) {
      const row = document.createElement('article');
      row.className = 'cartrow';
      const title = document.createElement('strong');
      title.textContent = order.reference;
      const summary = document.createElement('p');
      const caption = [historyDate.format(new Date(order.created_at)), money(order.total_cents / 100)].join(' · ');
      summary.textContent = caption + ' · ' + (states[order.payment_status] || 'Consultar con el club');
      const lines = document.createElement('ul');
      for (const line of order.lines) {
        const item = document.createElement('li');
        item.textContent = [line.garment, line.color, line.size, line.quantity + ' ud.', line.printed_number && 'Dorsal ' + line.printed_number].filter(Boolean).join(' · ');
        lines.append(item);
      }
      row.append(title, summary, lines);
      if (order.payment_status === 'awaiting_transfer') row.append(orderReceiptForm(order,summary,caption));
      row.dataset.reference = order.reference;
      if (navigator.clipboard?.writeText) {
        const copy = document.createElement('button');
        copy.type = 'button';
        copy.textContent = 'Copiar referencia';
        copy.onclick = async () => {
          try {
            await navigator.clipboard.writeText(order.reference);
            copy.textContent = 'Referencia copiada';
          } catch {
            historyStatus.textContent = 'Puedes seleccionar y copiar la referencia del pedido.';
          }
        };
        row.append(copy);
      }
      historyList.append(row);
    }
    filterOrderHistory();
    historyCursor = page.at(-1) || historyCursor;
    historyMore.hidden = result.data.length <= 20;
    historyStatus.textContent = historyCursor ? '' : 'Todavía no hay pedidos para este correo.';
  } finally {
    if (requestVersion === historyRequestVersion) historyMore.disabled = false;
  }
}

async function openOrderHistory(data) {
  if (!data?.access_token) throw Error('No se ha podido iniciar sesión.');
  historyToken = data.access_token;
  historyUser = data.user || null;
  historyEmailForm.reset();
  setHistoryRegistration(false);
  pendingHistoryIdentifier = '';
  verifiedHistorySession = null;
  historyCodeForm.reset();
  historyCodeForm.hidden = historyEmailForm.hidden = true;
  historyLogout.hidden = false;
  historyStatus.textContent = 'Cargando pedidos…';
  await loadOrderHistory();
}

let historyRegistering = false;
let pendingHistoryIdentifier = '';
let verifiedHistorySession = null;
const historyRegisterToggle = $('#historyRegisterToggle');
function setHistoryRegistration(active) {
  historyRegistering = active;
  $('#historyRegistration').hidden = !active;
  const {identifier, repeatPassword, password} = historyEmailForm.elements;
  identifier.disabled = repeatPassword.disabled = !active;
  identifier.required = repeatPassword.required = active;
  for (const name of ['profileName', 'profilePhone']) {
    historyEmailForm.elements[name].disabled = !active;
    historyEmailForm.elements[name].required = active;
  }
  password.autocomplete = active ? 'new-password' : 'current-password';
  historyEmailForm.querySelector('button[type=submit]').textContent = active ? 'Registrar cuenta' : 'Iniciar sesión';
  historyRegisterToggle.textContent = active ? 'Volver a iniciar sesión' : 'Crear cuenta';
}
historyRegisterToggle.onclick = () => {
  setHistoryRegistration(!historyRegistering);
  historyEmailForm.elements.email.focus();
};

historyEmailForm.onsubmit = async event => {
  event.preventDefault();
  const buttons = [...historyEmailForm.querySelectorAll('button')];
  if (buttons.some(button => button.disabled)) return;
  const register = historyRegistering;
  const email = historyEmailForm.elements.email.value.trim().toLowerCase();
  const password = historyEmailForm.elements.password.value;
  buttons.forEach(button => { button.disabled = true; });
  historyCodeForm.hidden = true;
  try {
    if (register && password.length < 8) throw Error('Elige una contraseña de al menos 8 caracteres.');
    const identifier = register ? normalizeMemberId(historyEmailForm.elements.identifier.value) : '';
    if (register && password !== historyEmailForm.elements.repeatPassword.value) throw Error('Las contraseñas no coinciden.');
    if (register && !/^(?:[0-9]{8}|[XYZ][0-9]{7})[A-Z]$/.test(identifier)) throw Error('Introduce un DNI o NIE completo, incluida la letra.');
    const body = {email, password};
    if (register) {
      const name = historyEmailForm.elements.profileName.value.trim();
      const phone = historyEmailForm.elements.profilePhone.value.trim();
      if (!name || !phone) throw Error('Introduce tu nombre completo y teléfono.');
      body.data = {full_name: name, phone, store_name: name, store_phone: phone, club_identifier_pending:identifier};
    }
    const path = register ? '/auth/v1/signup' : '/auth/v1/token?grant_type=password';
    const result = await clubRequest(path, {body});
    if (register && (['user_already_exists','email_exists'].includes(result.data?.code) ||
        (result.ok && Array.isArray(result.data?.identities) && result.data.identities.length === 0))) {
      historyStatus.textContent = 'Ese correo ya está registrado. Inicia sesión con tu contraseña.';
      historyEmailForm.elements.password.value = '';
      setHistoryRegistration(false);
      return;
    }
    if (!result.ok) {
      if (result.data?.code !== 'email_not_confirmed') {
        throw Error(register ? 'No se ha podido crear la cuenta. Comprueba los datos o inicia sesión si ya tienes cuenta.' : 'No se ha podido iniciar sesión. Comprueba el correo y la contraseña.');
      }
      const resend = await clubRequest('/auth/v1/resend', {body:{type:'signup',email}});
      if (!resend.ok) throw Error('No se ha podido reenviar el código. Espera un minuto y vuelve a intentarlo.');
    }
    if (!register && result.ok) {
      await openOrderHistory(result.data);
      return;
    }
    if (register && result.data?.access_token) {
      await clubRequest('/auth/v1/logout?scope=local', {token:result.data.access_token});
      throw Error('El registro requiere activar la confirmación por correo.');
    }
    historyEmail = email;
    pendingHistoryIdentifier = identifier;
    verifiedHistorySession = null;
    historyEmailForm.elements.repeatPassword.value = '';
    historyEmailForm.elements.identifier.value = '';
    historyEmailForm.elements.password.value = '';
    historyCodeForm.reset();
    historyCodeForm.hidden = false;
    historyStatus.textContent = 'Introduce el código de confirmación enviado a ' + email + '. Si ya tienes una cuenta confirmada, inicia sesión.';
    historyCodeForm.elements.code.focus();
  } catch (error) {
    historyStatus.textContent = error.message;
    if (historyToken) historyMore.hidden = false;
  } finally {
    buttons.forEach(button => { button.disabled = false; });
  }
};

historyCodeForm.onsubmit = async event => {
  event.preventDefault();
  const button = event.submitter;
  button.disabled = true;
  try {
    if (!verifiedHistorySession) {
      const result = await clubRequest('/auth/v1/verify', {body:{
        email: historyEmail, token: historyCodeForm.elements.code.value.trim(), type:'email',
      }});
      if (!result.ok || !result.data?.access_token) throw Error('Código incorrecto o caducado.');
      verifiedHistorySession = result.data;
    }
    if (pendingHistoryIdentifier) {
      const saved = await clubRequest('/rest/v1/rpc/bm_pinto_save_customer_identifier', {
        token: verifiedHistorySession.access_token,
        body:{identifier:pendingHistoryIdentifier},
      });
      if (!saved.ok) throw Error('Correo confirmado. No se pudo guardar el DNI/NIE. Pulsa de nuevo para reintentar.');
    }
    await openOrderHistory(verifiedHistorySession);
  } catch (error) {
    historyStatus.textContent = error.message;
    if (historyToken) historyMore.hidden = false;
  } finally {
    button.disabled = false;
  }
};
const historyRecoveryForm = $('#historyRecoveryForm');
const historyRecoveryHint = $('#historyRecoveryHint');
let recoveryEmail = '';
let recoveryToken = '';

$('#historyRecover').onclick = async event => {
  const emailInput = historyEmailForm.elements.email;
  if (!emailInput.reportValidity()) return;
  const button = event.currentTarget;
  button.disabled = true;
  try {
    const email = emailInput.value.trim().toLowerCase();
    const result = await clubRequest('/auth/v1/recover', {body:{email}});
    if (!result.ok) throw Error('No se pudo solicitar el código. Inténtalo más tarde.');
    recoveryEmail = email;
    recoveryToken = '';
    historyEmailForm.elements.password.value = '';
    historyEmailForm.hidden = historyCodeForm.hidden = true;
    historyRecoveryForm.reset();
    historyRecoveryForm.hidden = false;
    historyStatus.textContent = '';
    historyRecoveryHint.textContent = 'Si hay una cuenta con ese correo, recibirás un código de recuperación.';
    historyRecoveryForm.elements.code.focus();
  } catch (error) {
    historyStatus.textContent = error.message;
  } finally {
    button.disabled = false;
  }
};

function closePasswordRecovery() {
  const token = recoveryToken;
  recoveryEmail = recoveryToken = '';
  historyRecoveryForm.reset();
  historyRecoveryForm.hidden = true;
  historyEmailForm.hidden = false;
  setHistoryRegistration(false);
  if (token) clubRequest('/auth/v1/logout?scope=local', {token}).catch(() => {});
}
$('#historyRecoveryBack').onclick = () => closePasswordRecovery();

historyRecoveryForm.onsubmit = async event => {
  event.preventDefault();
  const {code, password, repeatPassword} = historyRecoveryForm.elements;
  const button = event.submitter;
  if (button.disabled) return;
  button.disabled = $('#historyRecoveryBack').disabled = true;
  try {
    if (password.value !== repeatPassword.value) throw Error('Las contraseñas no coinciden.');
    if (!recoveryToken) {
      const verified = await clubRequest('/auth/v1/verify', {
        body:{email:recoveryEmail, token:code.value.trim(), type:'recovery'},
      });
      if (!verified.ok || !verified.data?.access_token) throw Error('Código incorrecto o caducado.');
      recoveryToken = verified.data.access_token;
    }
    const updated = await clubRequest('/auth/v1/user', {
      method:'PUT', token:recoveryToken, body:{password:password.value},
    });
    if (updated.status === 401) {
      closePasswordRecovery();
      historyStatus.textContent = 'Solicita un nuevo código de recuperación.';
      return;
    }
    if (!updated.ok) throw Error('No se pudo guardar la contraseña. Elige otra o vuelve a intentarlo.');
    closePasswordRecovery();
    historyStatus.textContent = 'Contraseña cambiada. Ya puedes iniciar sesión.';
    historyEmailForm.elements.password.focus();
  } catch (error) {
    historyRecoveryHint.textContent = error.message;
  } finally {
    button.disabled = $('#historyRecoveryBack').disabled = false;
  }
};

historyMore.onclick = () => loadOrderHistory().catch(error => { historyStatus.textContent = error.message; });
historyLogout.onclick = () => {
  const token = historyToken;
  clearOrderHistory();
  if (token) clubRequest('/auth/v1/logout?scope=local', {token}).catch(() => {});
};
;
for (const button of document.querySelectorAll('.password-toggle')) {
  const field = button.parentElement.querySelector('input');
  const setVisibility = visible => {
    field.type = visible ? 'text' : 'password';
    const action = visible ? 'Ocultar' : 'Mostrar';
    button.textContent = action;
    button.setAttribute('aria-label', action + ' ' + button.dataset.passwordLabel.toLowerCase());
    button.setAttribute('aria-pressed', String(visible));
  };
  button.addEventListener('click', () => setVisibility(field.type === 'password'));
  field.form.addEventListener('reset', () => setVisibility(false));
  field.closest('dialog')?.addEventListener('close', () => setVisibility(false));
  if (field.closest('#myOrders')) window.addEventListener('hashchange', () => setVisibility(false));
}
;
for (const button of document.querySelectorAll('[data-store-legal]')) {
  button.addEventListener('click', () => {
    const dialog = $('#storeLegal');
    const topic = button.dataset.storeLegal;
    for (const section of dialog.querySelectorAll('[data-legal-content]')) {
      section.hidden = section.dataset.legalContent !== topic;
    }
    dialog.setAttribute('aria-labelledby', topic + 'Title');
    dialog.showModal();
    dialog.scrollTop = 0;
  });
}
