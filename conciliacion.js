// Usa exclusivamente los pedidos autorizados por el panel de tienda.
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const view = byId('bankView'), rows = byId('bankRows');
  const query = byId('bankQuery'), amount = byId('bankAmount'), state = byId('bankState');
  const message = byId('cloudMessage');
  const normalize = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase();
  const compact = s => normalize(s).replace(/[^A-Z0-9]/g,'');
  const concept = (ref,name) => ('TIENDA '+ref+' '+normalize(name).replace(/[^A-Z0-9 ]/g,' ').replace(/\s+/g,' ')).trim().slice(0,140);
  const paid = o => o.payment_status === 'confirmed';
  const status = o => paid(o) ? 'Pago confirmado' : o.payment_status === 'receipt_received' ? 'Justificante recibido' : 'Pendiente de justificante';
  const date = o => o.created_at ? new Date(o.created_at).toLocaleDateString('es-ES',{timeZone:'Europe/Madrid'}) : '';
  let orders = [], filtered = [], page = 0;
  const size = 25;

  function collect(panel) {
    const all = new Map();
    for (const batch of panel?.archives || []) {
      for (const o of batch.snapshot || []) {
        if (o.id && o.reference) all.set(o.id,{...o,archived:true});
      }
    }
    for (const o of panel?.orders || []) all.set(o.id,o);
    return [...all.values()].sort((a,b)=>Number(paid(a))-Number(paid(b)) || String(b.created_at).localeCompare(String(a.created_at)));
  }

  function search() {
    page = 0;
    const value = amount.value.trim().replace(/\s|€/g,'').replace(/\.(?=\d{3}(?:[.,]|$))/g,'');
    const invalid = amount.value.trim() && !/^\d+(?:[.,]\d{1,2})?$/.test(value);
    const cents = Math.round(Number(value.replace(',','.'))*100);
    const q = compact(query.value), tokens = normalize(query.value).split(/[^A-Z0-9]+/).filter(Boolean);
    const exact = /(?:TIENDA)?T\d{6,19}|BMP[A-F0-9]{16}|PINTO\d{15}/.test(q);
    const refs = q.match(/BMP[A-F0-9]{16}|PINTO\d{15}|T\d{6,19}/g) || [];
    filtered = invalid ? [] : orders.filter(o=>{
      if (state.value && paid(o)!==(state.value==='paid')) return false;
      if (value && Number(o.total_cents)!==cents) return false;
      const keys = [o.reference,o.transfer_reference].filter(Boolean).map(compact);
      if (exact) return keys.some(k=>refs.includes(k));
      const name = compact(o.recipient);
      return !q || keys.some(k=>k.includes(q)) || tokens.length>0 && tokens.every(t=>name.includes(t));
    });
    amount.setAttribute('aria-invalid',String(Boolean(invalid)));
    byId('bankTotal').textContent = invalid ? 'Introduce un importe como 52,00.' :
      filtered.length+' '+(filtered.length===1?'pedido':'pedidos')+' · '+money(filtered.reduce((sum,o)=>sum+Number(o.total_cents),0)/100);
    byId('bankExcel').disabled = !filtered.length;
    render();
  }

  function render() {
    if (!filtered.length) { rows.textContent='No hay pedidos con estos filtros.'; return; }
    const start = size*page;
    const cells = filtered.slice(start,start+size).map((o,i)=>{
      const receipts = (o.receipts || []).map((r,j)=>'<button data-file="'+j+'">Justificante'+(o.receipts.length>1?' '+(j+1):'')+'</button>').join('');
      return `<tr data-row="${start+i}">
        <td><strong>${esc(o.transfer_reference || o.reference)}</strong><small>${esc(o.transfer_reference ? o.reference : '')}</small></td>
        <td>${esc(o.recipient)}<small>${esc(date(o))}</small></td>
        <td><strong>${money(o.total_cents/100)}</strong></td>
        <td><span class="${paid(o)?'bank-paid':'bank-open'}">${status(o)}</span></td>
        <td>${receipts || (o.archived && !o.receipts ? '<button data-files>Ver justificantes</button>' : '<small>Sin justificante</small>')}
        ${paid(o)||o.archived?'':'<button data-confirm>Confirmar ingreso</button>'}</td>
      </tr>`;
    }).join('');
    rows.innerHTML = '<table><thead><tr><th>Referencia</th><th>Comprador</th><th>Importe</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>'+cells+'</tbody></table>'+
      (filtered.length>size ? `<div class="bank-tools"><button data-move="-1" ${page?'':'disabled'}>Anterior</button> Página ${page+1} de ${Math.ceil(filtered.length/size)} <button data-move="1" ${start+size<filtered.length?'':'disabled'}>Siguiente</button></div>` : '');
  }

  rows.onclick = async e => {
    const button = e.target.closest('button');
    if (!button || button.disabled) return;
    if (button.dataset.move) { page+=Number(button.dataset.move); render(); return; }
    const o = filtered[Number(button.closest('tr').dataset.row)];
    const panel = cloudPanel;
    if (!o || !panel) return;
    button.disabled = true;
    message.textContent = '';
    try {
      if ('confirm' in button.dataset && !o.archived && !paid(o)) {
        if (!confirm('¿Has comprobado en el banco el ingreso de '+money(o.total_cents/100)+' de '+o.recipient+' para '+(o.transfer_reference || o.reference)+'?')) return;
        button.textContent = 'Confirmando…';
        await cloudRpc('bm_pinto_confirm_test_payment',{order_id:o.id});
        if (panel===cloudPanel) {
          await refreshCloudPanel();
          if (cloudPanel && orders.some(item=>item.id===o.id && paid(item))) {
            message.textContent = 'Pago confirmado · '+(o.transfer_reference || o.reference)+' · '+money(o.total_cents/100);
            if (!filtered.some(item=>item.id===o.id)) message.textContent += ' El pedido ya no coincide con los filtros.';
            message.scrollIntoView({block:'nearest'});
          } else if (cloudPanel===panel) {
            button.replaceWith('Ingreso guardado. Actualiza la lista.');
            message.textContent = 'Ingreso guardado. Actualiza la lista para ver el cambio.';
            message.scrollIntoView({block:'nearest'});
          }
        }
      } else if ('files' in button.dataset) {
        const paths = await cloudRpc('bm_pinto_store_receipts_270',{p_order:o.id});
        if (panel!==cloudPanel) return;
        o.receipts = paths.map(object_path=>({object_path}));
        render();
      } else if ('file' in button.dataset) {
        await viewPrivate('bm-pinto-justificantes',o.receipts[Number(button.dataset.file)].object_path);
      }
    } catch (error) {
      if (panel===cloudPanel) {
        message.textContent = error.message;
        if ('confirm' in button.dataset) {
          button.textContent = 'Confirmar ingreso';
          const cell = button.closest('td');
          const warning = cell.querySelector('[role="alert"]') || document.createElement('small');
          warning.setAttribute('role','alert');
          warning.textContent = error.message === 'No hay lote abierto'
            ? 'Falta un lote abierto. Avisa al administrador antes de reintentar.'
            : 'No se pudo confirmar. '+error.message;
          cell.append(warning);
        }
      }
    }
    finally { button.disabled=false; }
  };

  function workbook(list) {
    const xml = s => String(s??'').replace(/[\x00-\x1f]/g,' ').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
    const header = ['Fecha','Referencia bancaria','Pedido','Comprador','Importe (€)','Estado','Lote'];
    const values = list.map(o=>[date(o),o.transfer_reference,o.reference,o.recipient,o.total_cents/100,status(o),o.batch_id]);
    const data = [header,...values].map((row,i)=>'<row>'+row.map((v,j)=>i && j===4 ?
      '<c><v>'+Number(v).toFixed(2)+'</v></c>' : '<c t="inlineStr"><is><t>'+xml(v)+'</t></is></c>').join('')+'</row>').join('');
    const ns='http://schemas.openxmlformats.org/';
    const rel=(type,target)=>'<Relationships xmlns="'+ns+'package/2006/relationships"><Relationship Id="rId1" Type="'+ns+'officeDocument/2006/relationships/'+type+'" Target="'+target+'"/></Relationships>';
    return zipStore([
      ['[Content_Types].xml',`<Types xmlns="${ns}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`],
      ['_rels/.rels',rel('officeDocument','xl/workbook.xml')],
      ['xl/workbook.xml',`<workbook xmlns="${ns}spreadsheetml/2006/main" xmlns:r="${ns}officeDocument/2006/relationships"><sheets><sheet name="Conciliación" sheetId="1" r:id="rId1"/></sheets></workbook>`],
      ['xl/_rels/workbook.xml.rels',rel('worksheet','worksheets/sheet1.xml')],
      ['xl/worksheets/sheet1.xml',`<worksheet xmlns="${ns}spreadsheetml/2006/main"><cols><col min="1" max="1" width="15" customWidth="1"/><col min="2" max="4" width="32" customWidth="1"/><col min="5" max="7" width="19" customWidth="1"/></cols><sheetData>${data}</sheetData><autoFilter ref="A1:G${list.length+1}"/></worksheet>`]
    ]);
  }
  byId('bankExcel').onclick=()=>{
    try {
      requireClubToken();
      if (!filtered.length || !cloudPanel) return;
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob([workbook(filtered)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
      a.download='Conciliacion-tienda-'+new Date().toISOString().slice(0,10)+'.xlsx';
      a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),1000);
    } catch(error) {message.textContent=error.message;}
  };
  function show(bank) {
    view.hidden=!bank;
    byId('orderBatches').hidden=bank;
    byId('bankTab').setAttribute('aria-pressed',String(bank));
    byId('ordersTab').setAttribute('aria-pressed',String(!bank));
    if (bank) { search(); query.focus(); }
  }
  byId('ordersTab').onclick=()=>show(false);
  byId('bankTab').onclick=()=>show(true);
  byId('bankReload').onclick=refreshCloudPanel;
  query.oninput=amount.oninput=state.onchange=search;
  byId('bankClear').onclick=()=>{query.value=amount.value=state.value='';search();};
  window.StoreBank = {
    concept,
    refresh(){ orders=collect(cloudPanel); if (!view.hidden) search(); },
    reset(){orders=[];filtered=[];rows.replaceChildren();byId('bankTotal').textContent='';query.value=amount.value=state.value='';show(false);}
  };
})();
