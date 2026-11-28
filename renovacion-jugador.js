(() => {
 'use strict';
 const playerId=new URLSearchParams(location.search).get('renovar');
 window.ClubRenewal={
  async context(){if(!playerId)return null;const session=await window.ClubAuth.getSession();if(!session)throw Error('Inicia sesión desde Mi club para renovar la ficha.');const data=await window.ClubAuth.authorized('/rest/v1/rpc/bm_pinto_player_renewal_context',{p_player_id:playerId});if(!data.open)throw Error('Las renovaciones de '+data.season+' todavía no están abiertas.');if(data.already_registered)throw Error('Este jugador ya tiene una inscripción en '+data.season+'. Consulta su ficha para revisar los datos.');return data;},
  fill(data,form,player){
   const p=data.dossier.player,profile=p.profile||{},detail=profile.details||{},old=profile.archive||{},sports=profile.sports||{},contact=data.dossier.contacts?.find(c=>c.confirmed&&['mother','father','guardian'].includes(c.relationship));
   const field=name=>player.querySelector('[name="'+name+'"]'),set=(name,value)=>{if(value!==undefined&&value!==null)field(name).value=String(value);};
   set('playerName',p.name);set('birth',p.birth);field('playerName').readOnly=true;field('birth').readOnly=true;set('division',sports.division||({Masculino:'male',Femenino:'female'})[old.division]);set('playerId',detail.playerId||(!data.dossier.is_minor?old.identifier:''));
   field('noPlayerId').checked=data.dossier.is_minor&&!detail.playerId;set('address',detail.address||old.address);const town=detail.town||old.town;if([...field('town').options].some(o=>o.value===town))set('town',town);else if(town){set('town','other');set('otherTown',town);}
   set('registeredInPinto',detail.registeredInPinto||old.registeredInPinto);set('hasKit','yes');set('printName',sports.equipment?.printName||old.printName);set('shirt',sports.equipment?.shirt||old.shirt);set('shorts',sports.equipment?.trousers||old.trousers);
   player.dispatchEvent(new Event('change',{bubbles:true}));
   form.elements.contact.value=data.dossier.is_minor?contact?.name||profile.contact?.name||old.contactName||'':p.name;form.elements.contactIdentifier.value=data.dossier.is_minor?detail.guardianId||'':detail.playerId||old.identifier||'';form.elements.email.value=contact?.email||profile.contact?.email||old.contactEmail||window.ClubAuth.current()?.user?.email||'';form.elements.phone.value=contact?.phone||profile.contact?.phone||old.phone||'';if(contact)form.elements.contactRelationship.value=contact.relationship;
   for(const name of ['outings','transport','images','hasHealth'])set(name,'');field('healthConsent').checked=false;form.elements.privacyRead.checked=false;form.elements.member.checked=false;field('ownMember').checked=false;
   const notice=document.createElement('p');notice.className='form-message';notice.textContent='Renovación de '+p.name+' · '+data.season+'. Revisa los datos, las tallas y el pack. Confirma de nuevo las autorizaciones. El dorsal se volverá a comprobar antes de guardar. Para corregir el nombre o el nacimiento, contacta con el club.';form.before(notice);
  }
 };
})();
