(() => {
  'use strict';
  const iban = 'ES2500810367180001796783';
  const clean=value=>String(value||'').replace(/[\r\n\t]+/g,' ').replace(/ +/g,' ').trim();
  // El concepto se comparte entre el resumen, la subida y los reintentos.
  const bankText = value => clean(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'')
    .toUpperCase().replace(/[^A-Z0-9 ]/g,' ').replace(/ +/g,' ').trim();
  const namesOf = value => String(value || '').replace(/\S*@\S*/g,'').split(/[,;+]/)
    .map(bankText).filter(Boolean);
  function joinConcept(prefix, names) {
    const people = [...new Set(names)].join(' + ');
    return [prefix,people].filter(Boolean).join(' ').slice(0,140).trim();
  }
  function activityConcept(parties) {
    const titles = new Set(), names = [];
    for (const party of parties) {
      const title = bankText(party.title)
        .replace(/^VENTA (?:DE )?LOTERIA\b/,'LOTERIA')
        .replace(/^CALENDARIO DEL CLUB\b/,'CALENDARIO');
      titles.add(title || 'ACTIVIDAD');
      const players = namesOf(party.transfer_name);
      names.push(...(players.length ? players : namesOf(party.label)));
    }
    const label = [...titles].join(' + ');
    const prefix = label.length > 75 ? label.slice(0,71).trim()+' ETC' : label;
    return joinConcept(prefix,names.length ? names : ['FAMILIA']);
  }
  function concept({kind,name='',installment,parties,detail='',season='',date='',reference=''}={}) {
    if (parties) return parties.length ? activityConcept(parties) : '';
    const type = bankText(kind);
    if (type==='SOCIO') return joinConcept(type,namesOf(name));
    if (type==='CUOTA') {
      const number = installment ?? bankText(detail).replace(/^PAGO /,'');
      const payment = number==='single' || number==='UNICO' ? 'UNICA' : number;
      return joinConcept(('CUOTA '+payment).trim(),namesOf(name));
    }
    if (type!=='TIENDA') return activityConcept([{title:kind,transfer_name:name}]);
    // Los pedidos antiguos conservan su formato y su referencia original.
    const when=season||(date&&/^\d{4}-\d{2}-\d{2}/.test(date)?date.slice(0,10).split('-').reverse().join('/'):date);const prefix=[clean(kind).toLocaleUpperCase('es-ES').slice(0,45),clean(detail).slice(0,25)].filter(Boolean).join(' · '),suffix=[clean(when).slice(0,20),clean(reference).slice(0,40)].filter(Boolean).join(' · ');const room=Math.max(0,140-prefix.length-(suffix?suffix.length+3:0)-3);return [prefix,clean(name).slice(0,room),suffix].filter(Boolean).join(' · ').slice(0,140);
  }
  async function copy(value,feedback){try{await navigator.clipboard.writeText(value);if(feedback)feedback.textContent='Concepto copiado.';}catch{if(!feedback)return;feedback.replaceChildren();const hint=document.createElement('span'),field=document.createElement('textarea');hint.textContent='Selecciona y copia el texto marcado:';field.value=value;field.readOnly=true;field.rows=2;feedback.append(hint,field);field.focus();field.select();}}
  function render(container, concept = '') {
    const element = (tag, text) => {
      const node = document.createElement(tag);
      node.textContent = text;
      return node;
    };
    container.replaceChildren();
    container.className = 'transfer-details';
    container.append(element('h3', 'Pago por transferencia'));
    const details = document.createElement('dl');
    for (const [label, value] of [
      ['Titular', 'Club Balonmano Pinto'],
      ['IBAN', 'ES25 0081 0367 1800 0179 6783'],
      ...(concept ? [['Concepto', concept]] : []),
    ]) details.append(element('dt', label), element('dd', value));
    const feedback = element('p', '');
    feedback.className = 'transfer-feedback';
    feedback.setAttribute('role', 'status');
    const actions = element('div', '');
    actions.className = 'transfer-actions';
    for (const [label, value] of [['Copiar IBAN', iban], ...(concept ? [['Copiar concepto', concept]] : [])]) {
      const button = element('button', label);
      button.type = 'button';
      button.addEventListener('click', async () => {
        await copy(value,feedback);if(feedback.textContent==='Concepto copiado.'&&label==='Copiar IBAN')feedback.textContent='IBAN copiado.';
      });
      actions.append(button);
    }
    container.append(details, actions, element('p', concept
      ? 'Transfiere el importe indicado en el resumen con este concepto y adjunta el justificante. El club revisará el ingreso.'
      : 'Utiliza el importe y el concepto del pago que corresponda en el resumen. Adjunta su justificante para que el club revise el ingreso.'), feedback);
  }
  window.ClubTransfers = Object.freeze({render,concept,copy});
})();
