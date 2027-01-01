(() => {
  'use strict';
  const get = id => document.getElementById(id);
  const content = get('identityContent');
  if (!content) return;
  const cases = get('identityCases'), status = get('identityStatus'), history = get('identityHistory');
  const labels = { duplicate: 'Posibles jugadores duplicados', contact: 'Relaciones familiares por confirmar' };
  const roles = { father: 'Padre', mother: 'Madre', guardian: 'Tutor/a' };
  const pending = r => !r.decision || r.decision === 'review';
  const rpc = (name, body = {}) => window.ClubAuth.authorized('/rest/v1/rpc/' + name, body);
  let rows = null, active = '', closed = false, revision = 0, saving = false;

  function node(tag, text, cls) {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    if (cls) el.className = cls;
    return el;
  }

  function button(text, handler, primary = false) {
    const el = node('button', text, primary ? '' : 'secondary');
    el.type = 'button';
    el.onclick = handler;
    return el;
  }

  function counter(kind) {
    return rows ? rows.filter(r => r.kind === kind && pending(r)).length : null;
  }

  function updateTasks() {
    for (const kind of Object.keys(labels)) {
      const tile = get('task-' + kind);
      if (!tile) continue;
      tile.querySelector('strong').textContent = counter(kind) ?? 'Consultar';
      tile.setAttribute('aria-expanded', String(active === kind));
      tile.disabled = saving;
    }
  }

  function addTasks(task) {
    for (const [kind,label] of Object.entries(labels)) {
      const tile = task(counter(kind), label, () => open(kind));
      tile.id = 'task-' + kind;
      tile.setAttribute('aria-controls', content.id);
    }
    updateTasks();
  }

  function player(id, name, label) {
    const line = node('div', '', 'review-player');
    const link = node('a', label);
    link.href = 'ficha-jugador.html?player=' + encodeURIComponent(id);
    link.target = '_blank';
    link.rel = 'noopener';
    link.setAttribute('aria-label', label + ' de ' + name + ' (nueva pestaña)');
    line.append(node('span', name), link);
    return line;
  }

  function paint(message = '') {
    updateTasks();
    if (!active) return;
    const entries = (rows || []).filter(r => r.kind === active);
    const visible = entries.filter(r => pending(r) !== closed);
    get('identityTitle').textContent = closed ? (active === 'contact' ? 'Contactos sin vincular' : 'Coincidencias revisadas') : labels[active];
    status.textContent = message;
    cases.replaceChildren();
    history.hidden = !closed && !entries.some(r => !pending(r));
    history.textContent = closed ? 'Volver a pendientes' : active === 'contact' ? 'Ver contactos descartados' : 'Ver coincidencias revisadas';
    if (!rows) return;
    if (!visible.length) {
      cases.append(node('p', closed ? 'No hay casos cerrados.' : active === 'contact'
        ? 'No quedan relaciones familiares por confirmar.' : 'No quedan coincidencias por revisar.'));
      return;
    }
    for (const row of visible) cases.append(card(row));
  }

  function card(row) {
    const box = node('article', '', 'review-case');
    const contact = row.kind === 'contact';
    if (contact) {
      box.append(node('h4', row.name), node('p', row.email || 'Sin correo de contacto', 'review-detail'),
        node('strong', roles[row.relationship] + ' de'));
      for (const p of row.players) box.append(player(p.id, p.name, 'Ver ficha'));
      box.append(node('p', closed ? 'Se cerró el caso sin vincular el contacto.' :
        'Comprueba que es responsable de los menores indicados. Al confirmar, sus compras se vinculan a esta familia. El acceso a la cuenta se autoriza por separado.'));
    } else {
      const birth = row.birth.split('-').reverse().join('/');
      box.append(node('h4', 'Coinciden el nombre y la fecha de nacimiento'),
        node('p', 'Nacimiento · ' + birth, 'review-detail'),
        player(row.player_id, row.name, 'Ver primera ficha'), player(row.other_id, row.other_name, 'Ver segunda ficha'),
        node('p', closed ? (row.decision === 'distinct' ? 'Son personas distintas.' : 'Revisado y resuelto.') :
          'Compara ambas fichas. Si son del mismo jugador, corrige los datos antes de cerrar el caso. Las fichas se conservan por separado.'));
    }
    const actions = node('div', '', 'actions'), feedback = node('p', '', 'review-error');
    feedback.setAttribute('role','alert');
    const note = node('textarea');
    note.maxLength = 500;
    note.rows = 2;
    note.value = row.review_note || '';
    const decide = decision => save(row, decision, note.value.trim(), feedback);
    if (closed) {
      if (row.review_note) box.append(node('p', 'Nota del club · ' + row.review_note));
      actions.append(button('Volver a revisar', () => decide('review')));
    } else {
      const extra = node('details'), label = node('label', 'Nota interna (opcional)');
      label.append(note);
      extra.append(node('summary','Añadir nota del club'), label);
      extra.open = !!row.review_note;
      box.append(extra);
      if (contact) {
        const confirm = button('Confirmar relación', () => decide('confirm'), true);
        if (!row.email) {
          confirm.disabled = true;
          box.append(node('p','Para confirmar la relación, añade el correo desde la ficha.'));
        }
        actions.append(confirm, button('Rechazar', () => decide('reject')));
      } else {
        actions.append(button('Son personas distintas', () => decide('distinct'), true),
          button('Revisado y resuelto', () => decide('resolved')));
      }
    }
    box.append(actions, feedback);
    return box;
  }

  function lock(value) {
    saving = value;
    for (const id of ['identityRefresh','identityClose','identityHistory']) get(id).disabled = value;
    const selector = value ? 'button:enabled, textarea:enabled' : '[data-busy]';
    for (const el of cases.querySelectorAll(selector)) {
      el.disabled = value;
      el.toggleAttribute('data-busy', value);
    }
    updateTasks();
  }

  async function save(row, decision, note, feedback) {
    if (saving) return;
    const contact = decision === 'confirm' || decision === 'reject';
    if (contact) {
      const question = decision === 'confirm'
        ? '¿Confirmar a ' + row.name + ' y vincular sus compras a esta familia? No se dará acceso a la cuenta.'
        : '¿Rechazar la relación de ' + row.name + '? Se cerrará el caso sin vincular sus compras ni borrar datos.';
      if (!window.confirm(question)) return;
    }
    const current = ++revision;
    lock(true);
    feedback.textContent = '';
    try {
      if (contact) await rpc('bm_pinto_decide_contact_278', { p_case:row, p_confirm:decision === 'confirm', p_note:note });
      else await rpc('bm_pinto_review_identity_case', { p_key:row.key, p_decision:decision, p_note:note });
    } catch (error) {
      if (revision !== current) return;
      lock(false);
      feedback.textContent = error.status === 409
        ? 'Actualiza la lista. Si el caso sigue pendiente, comprueba en la ficha si el correo ya está vinculado a otra familia.'
        : 'No se pudo guardar la decisión. Actualiza la lista antes de volver a intentarlo.';
      return;
    }
    if (revision !== current) return;
    lock(false);
    closed = false;
    const message = {confirm:'Relación confirmada. El acceso a la cuenta sigue igual.',reject:'Relación rechazada. El contacto sigue sin vincular.',review:'Caso devuelto a pendientes.'}[decision] || 'Revisión guardada.';
    await refresh(message);
  }

  async function refresh(message = '') {
    const current = ++revision;
    if (active) {
      cases.replaceChildren();
      history.hidden = true;
      status.textContent = 'Consultando casos…';
    }
    try {
      const data = await rpc('bm_pinto_club_reviews_278');
      if (current !== revision) return;
      if (!Array.isArray(data)) throw Error();
      rows = data;
      paint(message);
    } catch {
      if (current !== revision) return;
      rows = null;
      paint((message ? message + ' ' : '') + 'No se pudo consultar la lista. Pulsa Actualizar para reintentar.');
    }
  }

  function open(kind, reuse = false) {
    active = kind;
    closed = false;
    content.hidden = false;
    get('identityTitle').textContent = labels[kind];
    updateTasks();
    get('identityTitle').focus({preventScroll:true});
    content.scrollIntoView({block:'start'});
    if (reuse) paint();
    else void refresh();
  }

  function close() {
    const tile = get('task-' + active);
    active = '';
    closed = false;
    content.hidden = true;
    cases.replaceChildren();
    status.textContent = '';
    updateTasks();
    tile?.focus();
  }

  function clear() {
    ++revision;
    rows = null;
    active = '';
    close();
    lock(false);
  }

  const reviewHashes = ['#relaciones', '#duplicados', '#revisiones'];
  window.addEventListener('hashchange', () => {
    if (get('panel').hidden || saving) return;
    if (reviewHashes.includes(location.hash)) {
      if (location.hash === '#revisiones' && active) close();
      start();
    } else if (active) close();
  });

  function start() {
    const kind = { '#relaciones':'contact', '#duplicados':'duplicate' }[location.hash];
    if (kind) open(kind);
    else void refresh().then(() => {
      if (rows && !active && location.hash === '#revisiones') {
        if (counter('contact') || counter('duplicate')) open(counter('contact') ? 'contact' : 'duplicate', true);
        else get('clubTasks').scrollIntoView({block:'start'});
      }
    });
  }

  get('identityRefresh').onclick = () => refresh();
  get('identityClose').onclick = () => {
    close();
    if (reviewHashes.includes(location.hash)) window.history.replaceState(window.history.state, '', location.pathname + location.search);
  };
  history.onclick = () => { closed = !closed; paint(); };
  window.ClubReviews = { addTasks, start, clear };
})();
