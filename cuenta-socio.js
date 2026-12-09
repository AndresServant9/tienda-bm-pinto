/* Estado personal, independiente de las solicitudes realizadas desde la app. */
(() => {
 'use strict';
 const node=(tag,text)=>{const el=document.createElement(tag);el.textContent=text;return el;};
 function render(target,state){
  if(!target)return;target.replaceChildren();
  const card=node('div','');card.className='account-membership-card';target.append(card);
  if(!state||!Array.isArray(state.seasons)){
   card.append(node('p','No se pudo consultar tu condición de socio. Actualiza para reintentar.'));return;
  }
  if(!state.identifier_linked){
   card.append(node('strong','Comprueba tu condición de socio'),node('p','Completa el DNI/NIE de tu cuenta para consultar el padrón del club.'));
   const a=node('a','Completar mis datos');a.href='/mis-datos';card.append(a);return;
  }
  if(state.is_member){
   card.dataset.active='true';card.append(node('strong','Socio activo'),node('p','Temporada '+state.season));
  }else card.append(node('p','No consta un alta de socio para la temporada '+state.season+'.'));
  for(const s of state.seasons.filter(s=>!s.current))card.append(node('p','Socio · Temporada '+s.season));
 }
 window.ClubMemberAccount={render};
})();
