/* Mejora progresiva: no almacena datos personales ni altera el cálculo o el envío. */
(() => {
  'use strict';
  function setup() {
    const form=document.querySelector('#registration');
    if(!form || form.dataset.stepsReady || form.dataset.ready!=='true')return;
    form.dataset.stepsReady='true';
    const players=document.querySelector('#players'),summary=document.querySelector('#summary');
    const review=form.querySelector('button[type=submit]');
    const progress=document.createElement('nav');progress.className='registration-progress';progress.setAttribute('aria-label','Pasos de la inscripción');
    const names=['Jugador y contacto','Equipación y permisos','Revisar y pagar'];
    const steps=names.map((name,i)=>{const b=document.createElement('button');b.type='button';b.textContent=(i+1)+' · '+name;b.onclick=()=>{if(i<step)show(i);};progress.append(b);return b;});
    form.before(progress);
    const errors=document.createElement('div');errors.id='registrationErrors';errors.className='form-message';errors.dataset.kind='error';errors.setAttribute('role','alert');errors.tabIndex=-1;errors.hidden=true;progress.after(errors);
    const actions=document.createElement('div');actions.className='registration-step-actions';
    const back=document.createElement('button');back.type='button';back.className='secondary';back.textContent='Anterior';
    const next=document.createElement('button');next.type='button';next.textContent='Continuar con equipación y permisos';
    actions.append(back,next);form.append(actions);
    let step=0;
    const collapses=new Map();
    function clearInlineError(){
      errors.hidden=true;
      form.querySelectorAll('[aria-describedby~="registrationErrors"]').forEach(el=>{
        const ids=el.getAttribute('aria-describedby').split(' ').filter(id=>id&&id!==errors.id);
        if(ids.length)el.setAttribute('aria-describedby',ids.join(' '));else el.removeAttribute('aria-describedby');
      });
    }
    function preparePlayers(){
      for(const player of players.children){
        if(collapses.has(player))continue;
        const body=document.createElement('div');body.className='player-body';
        for(const child of [...player.children])if(child.tagName!=='LEGEND')body.append(child);
        const toggle=document.createElement('button');toggle.type='button';toggle.className='player-toggle';toggle.hidden=true;
        body.id='player-body-'+crypto.randomUUID();toggle.setAttribute('aria-controls',body.id);toggle.setAttribute('aria-expanded','true');
        toggle.onclick=()=>{body.hidden=!body.hidden;toggle.setAttribute('aria-expanded',String(!body.hidden));toggle.textContent=label(player,body.hidden);};
        player.append(toggle,body);collapses.set(player,{body,toggle});
      }
      for(const [player] of collapses)if(!player.isConnected)collapses.delete(player);
      for(const [player,{body,toggle}]of collapses){toggle.hidden=players.children.length<2;toggle.textContent=label(player,body.hidden);}
    }
    function label(player,closed){return (closed?'Mostrar ':'Plegar ')+(player.querySelector('[name=playerName]').value.trim()||player.querySelector('legend').textContent);}
    function sync(){
      preparePlayers();
      form.querySelectorAll('[data-player-step]').forEach(part=>{part.hidden=Number(part.dataset.playerStep)!==step;});
      form.querySelectorAll('[data-registration-step]').forEach(part=>{part.hidden=Number(part.dataset.registrationStep)!==step;});
      document.querySelector('#add').hidden=step!==0;
      back.hidden=step===0;next.hidden=step!==0;review.hidden=step!==1;
      steps.forEach((b,i)=>{b.disabled=i>step;if(i===step)b.setAttribute('aria-current','step');else b.removeAttribute('aria-current');});
    }
    function show(value,focus=true){
      step=value;clearInlineError();summary.hidden=value!==2;form.hidden=value===2;sync();
      for(const {body,toggle}of collapses.values()){body.hidden=false;toggle.setAttribute('aria-expanded','true');}
      if(focus){progress.scrollIntoView({block:'start'});steps[step].focus();}
    }
    function fieldsFor(value){return [...form.querySelectorAll('input,select,textarea')].filter(el=>{
      const group=el.closest('[data-player-step],[data-registration-step]');
      // Contact is conditional on age and is managed by inscripcion.js.
      return group?Number(group.dataset.playerStep??group.dataset.registrationStep)===value:value===0&&Boolean(el.closest('#contactFields'));
    });}
    function reveal(el){
      const group=el.closest('[data-player-step],[data-registration-step]');
      const value=group?Number(group.dataset.playerStep??group.dataset.registrationStep):0;
      show(value,false);
      const body=el.closest('.player-body');if(body){body.hidden=false;body.previousElementSibling?.setAttribute('aria-expanded','true');}
      el.focus();el.scrollIntoView({block:'center',behavior:'smooth'});
      // Dorsal select is an internal backing field: focus its visible picker instead.
      if(el.name==='dorsal')el.closest('.player')?.querySelector('.dorsal-picker-button')?.focus();
    }
    function validate(value){
      const el=fieldsFor(value).find(el=>!el.disabled&&!el.checkValidity());
      if(!el){clearInlineError();return true;}
      el.setAttribute('aria-invalid','true');
      reveal(el);
      // DNI/NIE ya dispone de una indicación junto al campo: no repetirla.
      if(el.documentError&&!el.documentError.hidden)return false;
      const visible=el.name==='dorsal'?el.closest('.player').querySelector('.dorsal-picker-button'):el;
      visible.insertAdjacentElement('afterend',errors);
      el.setAttribute('aria-describedby',[...new Set((el.getAttribute('aria-describedby')||'').split(' ').filter(Boolean).concat(errors.id))].join(' '));
      errors.textContent=el.validity.valueMissing
        ? el.type==='checkbox'?'Marca esta casilla para continuar.':el.tagName==='SELECT'?'Selecciona una opción para continuar.':'Completa este campo para continuar.'
        : el.type==='email'?'Revisa el correo electrónico.':el.validationMessage||'Revisa este campo para continuar.';
      errors.hidden=false;
      visible.scrollIntoView({block:'center',behavior:'smooth'});
      return false;
    }
    // Mostrar el primer error en su paso, manteniendo las reglas nativas.
    form.noValidate=true;
    next.onclick=()=>{if(validate(0))show(1);};back.onclick=()=>show(0);
    form.addEventListener('submit',event=>{
      if(step===0){event.preventDefault();event.stopImmediatePropagation();if(validate(0))show(1);return;}
      if(!validate(0)||!validate(1)){event.preventDefault();event.stopImmediatePropagation();}
    },true);
    form.addEventListener('club-registration-reviewed',()=>show(2,false));
    form.addEventListener('club-registration-invalid',event=>{if(event.detail?.field)reveal(event.detail.field);});
    document.querySelector('#editRegistration').addEventListener('click',()=>show(1));
    form.addEventListener('input',event=>{clearInlineError();if(event.target.matches('input,select,textarea')&&event.target.validity.valid)event.target.removeAttribute('aria-invalid');preparePlayers();});
    form.addEventListener('change',()=>sync());
    new MutationObserver(()=>{preparePlayers();sync();}).observe(players,{childList:true});
    show(0,false);
  }
  document.addEventListener('club-registration-ready',setup);
  setup();
})();
