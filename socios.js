const profile = document.querySelector('#profile');
const renewal = document.querySelector('#renewal');
const statusMessage = document.querySelector('#status');
const choices = [...document.querySelectorAll('input[name="kind"]')];
const receiptStep = document.querySelector('#receiptStep');
const requestSummary = document.querySelector('#requestSummary');
const api = 'https://dfwnzfznhnkcqrdcydnx.supabase.co/rest/v1/rpc/bm_pinto_submit_membership_request';
const key = 'sb_publishable_U3568BhgdgCt7ysDU5l1CA_1CenKkjU';
const currency = new Intl.NumberFormat('es-ES', {style: 'currency', currency: 'EUR'});
let draft;
let reviewRequestId = crypto.randomUUID();
let membershipCampaign,campaignError;
const campaignReady=window.ClubCampaign.load().then(config=>{membershipCampaign=config.membership;document.querySelector('h1').textContent='Socios '+membershipCampaign.season;document.title='Socios '+membershipCampaign.season+' · Club Balonmano Pinto';document.querySelector('#membershipFeeNote').textContent='Cuota anual de socio de '+currency.format(membershipCampaign.membershipFee)+'. El club te enviará el carné al validar la solicitud.';if(membershipCampaign.open===false)throw Error('Las altas y renovaciones de '+membershipCampaign.season+' todavía no están abiertas.');}).catch(error=>{membershipCampaign=null;campaignError=error.message||'No se pudo consultar la campaña. Recarga la página para reintentar.';clearStatus();for(const form of [profile,renewal])form.querySelector('button[type=submit]').disabled=true;const note=document.querySelector('#membershipFeeNote');if(note.textContent.startsWith('Consultando'))window.ClubCampaign.showLoadError?.(note,error,campaignError);});
const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
campaignReady.then(()=>{if(membershipCampaign)window.ClubCampaign.linkPrivacy?.(document,membershipCampaign.privacyVersion);});
for(const input of document.querySelectorAll('input[name=birth]')){input.min='1900-01-01';input.max=today;}
renewal.elements.identifier.addEventListener('input',()=>{renewal.elements.birth.value='';renewal.elements.birth.required=false;document.querySelector('#renewalBirthField').hidden=true;});
const memberDataActions=document.querySelector('#memberDataActions');
if(memberDataActions && window.ClubAuth){
  const showActions=session=>{memberDataActions.hidden=!session;};
  window.ClubAuth.subscribe(showActions);showActions(window.ClubAuth.current());
  document.querySelector('#useMemberAccount').onclick=()=>{
    const user=window.ClubAuth.current()?.user;if(!user)return;
    const data=user.user_metadata||{};
    profile.elements.fullName.value=data.full_name||data.fullName||'';
    profile.elements.email.value=user.email||'';
    profile.elements.phone.value=data.phone||user.phone||'';
    clearStatus();
    document.querySelector('#memberDataHelp').textContent='Hemos copiado los datos disponibles de tu cuenta. Revisa los datos y completa el DNI/NIE del socio.';
    profile.elements.fullName.focus();
  };
}

function identifierValue(form) {
  return form.elements.identifier.value.replace(/[\s.-]/g, '').toUpperCase();
}
function isValidMembershipIdentifier(identifier) {
  if (!/^(?:[0-9]{8}|[XYZ][0-9]{7})[A-Z]$/.test(identifier)) return false;
  const digits = identifier.slice(0, -1).replace(/^[XYZ]/, letter => ({X: '0', Y: '1', Z: '2'})[letter]);
  return 'TRWAGMYFPDXBNJZSQVHLCKE'[Number(digits) % 23] === identifier.slice(-1);
}

function clearStatus() {
  if(campaignError){statusMessage.hidden=false;statusMessage.dataset.kind='error';statusMessage.textContent=campaignError;return;}
  statusMessage.textContent = '';
  statusMessage.hidden = true;
  statusMessage.dataset.kind = 'info';
}

const signupCheck=document.querySelector('#signupCheck');
const signupCode=document.querySelector('#signupCode');
let challenge;
function resetChallenge(){
  challenge=null;
  signupCheck.hidden=true;
  signupCode.value='';
  profile.querySelector('button[type=submit]').textContent='Revisar alta';
}
for(const input of [profile.elements.identifier,profile.elements.email])input.addEventListener('input',resetChallenge);
document.querySelector('#signupRetry').onclick=()=>{resetChallenge();profile.requestSubmit();};
async function verifySignup(doc,email,session){
  if(session?.user?.email?.trim().toLowerCase()===email && session.access_token)return null;
  if(challenge?.proof && challenge.doc===doc && challenge.email===email && challenge.until>Date.now())return challenge.proof;
  if(!challenge || challenge.doc!==doc || challenge.email!==email || challenge.proof){
    resetChallenge();
    statusMessage.textContent='Enviando el código…';
    const response=await fetch(new URL('/functions/v1/codigo-alta',api),{
      method:'POST',headers:memberHeaders(null),body:JSON.stringify({doc,email}),signal:AbortSignal.timeout(25000)
    });
    if(response.status===429)throw Error('Espera al menos un minuto antes de solicitar otro código.');
    if(!response.ok)throw Error('No se pudo enviar el código. Inténtalo más tarde.');
    const {id}=await response.json();
    if(!id)throw Error('No se pudo enviar el código.');
    challenge={id,doc,email};
    signupCheck.hidden=false;
    profile.querySelector('button[type=submit]').textContent='Confirmar código y revisar alta';
    statusMessage.textContent='Introduce el código enviado a tu correo. Caduca en 10 minutos.';
    return false;
  }
  if(!/^\d{8}$/.test(signupCode.value.trim()))throw Error('Escribe los 8 dígitos del código.');
  const response=await fetch(new URL('/rest/v1/rpc/bm_pinto_verify_signup_266',api),{
    method:'POST',headers:memberHeaders(null),body:JSON.stringify({p_id:challenge.id,p_code:signupCode.value.trim()}),
    signal:AbortSignal.timeout(12000)
  });
  const proof=response.ok && await response.json();
  if(!proof)throw Error('Código incorrecto o caducado. Revísalo o solicita otro.');
  challenge.proof=proof;
  challenge.until=Date.now()+55*60*1000;
  signupCheck.hidden=true;
  signupCode.value='';
  profile.querySelector('button[type=submit]').textContent='Revisar alta';
  return proof;
}
function memberHeaders(session) {
  const headers = {apikey:key, 'Content-Type':'application/json'};
  if(session?.access_token) headers.Authorization = 'Bearer ' + session.access_token;
  return headers;
}
function selectMode() {
  draft = null;
  receiptStep.reset();
  receiptStep.hidden = true;
  const renew = choices.find(choice => choice.checked).value === 'renew';
  profile.hidden = renew;
  renewal.hidden = !renew;
  clearStatus();
}
window.ClubAuth?.subscribe(session=>{
  if(draft && draft.account !== session?.user?.id) {
    reviewRequestId = crypto.randomUUID();
    selectMode();
  }
});
for (const choice of choices) choice.addEventListener('change', selectMode);
for (const form of [profile, renewal]) {
  form.oninput = clearStatus;
  form.onsubmit = async event => {
    event.preventDefault();
    await campaignReady;if(!membershipCampaign)return;
    const button = form.querySelector('button[type="submit"]');
    if (button.disabled) return;
    const identifier = form.elements.identifier;
    const normalized = identifierValue(form);
    statusMessage.hidden = false;
    statusMessage.dataset.kind = 'error';
    if (!isValidMembershipIdentifier(normalized)) {
      statusMessage.textContent = 'DNI o NIE incorrecto. Revisa el número y la letra del documento.';
      identifier.focus();
      return;
    }
    const kind = form === profile ? 'new' : 'renew';
    const session = await window.ClubAuth?.getSession().catch(()=>null);
    if (kind === 'renew' && !session?.access_token) {
      statusMessage.textContent='Para renovar, inicia sesión con el correo vinculado al socio.';
      window.ClubAccount?.open();
      return;
    }
    const data = Object.fromEntries(new FormData(form));
    delete data.identifier;
    if(!data.birth)delete data.birth;
    let reservation,proof;
    const requestId = kind === 'new' ? reviewRequestId : crypto.randomUUID();
    if (kind === 'new') {
      const controls = [...form.elements, ...choices];
      controls.forEach(control => { control.disabled = true; });
      statusMessage.textContent = 'Comprobando las inscripciones y calculando la cuota…';
      statusMessage.dataset.kind = 'info';
      try {
        proof=await verifySignup(normalized,data.email.trim().toLowerCase(),session);
        if(proof===false)return;
        statusMessage.textContent='Calculando la cuota…';
        const response = await fetch(new URL('/rest/v1/rpc/bm_pinto_prepare_membership_quote', api), {
          method: 'POST',
          headers: memberHeaders(session),
          body: JSON.stringify({p_id: requestId, p_identifier: normalized, p_email: data.email.trim(),p_proof:proof}),
          signal: AbortSignal.timeout(15000),
        });
        if (!response.ok) {
          throw Error('No hemos podido validar los datos. Contacta con el club antes de pagar.');
        }
        reservation = await response.json();
        if (!reservation?.id) throw Error('No se pudo confirmar la reserva. Vuelve a intentarlo.');
        reviewRequestId = reservation.id;
      } catch (error) {
        statusMessage.dataset.kind = 'error';
        statusMessage.textContent = error.message;
        return;
      } finally {
        controls.forEach(control => { control.disabled = false; });
        if(!signupCheck.hidden)signupCode.focus();
      }
    }
    if (kind === 'renew') {
      const controls = [...form.elements, ...choices];
      controls.forEach(control => { control.disabled = true; });
      statusMessage.textContent = 'Comprobando el histórico de socios…';
      statusMessage.dataset.kind = 'info';
      try {
        const result = await fetch(new URL('/rest/v1/rpc/bm_pinto_check_membership_renewal_192', api), {
          method: 'POST',
          headers: memberHeaders(session),
          body: JSON.stringify({p_identifier: normalized}),
          signal: AbortSignal.timeout(12000),
        });
        if (result.status === 429) throw Error('Hay demasiadas consultas. Inténtalo dentro de un minuto.');
        if (!result.ok) throw Error('No se pudo comprobar el padrón. Inténtalo de nuevo.');
        const check=await result.json();
        if(typeof check?.eligible!=='boolean'||typeof check.needs_birth!=='boolean')throw Error('No se pudo comprobar el padrón. Inténtalo de nuevo.');
        if (!check.eligible) {
          statusMessage.dataset.kind = 'error';
          statusMessage.textContent = 'No se ha podido validar la renovación con esta cuenta. Revisa los datos o contacta con el club.';
          return;
        }
        if(check.needs_birth){document.querySelector('#renewalBirthField').hidden=false;renewal.elements.birth.required=true;if(!data.birth){statusMessage.dataset.kind='error';statusMessage.textContent='Completa tu fecha de nacimiento para renovar.';renewal.elements.birth.disabled=false;renewal.elements.birth.focus();return;}}
      } catch (error) {
        statusMessage.dataset.kind = 'error';
        statusMessage.textContent = error.message;
        return;
      } finally {
        controls.forEach(control => { control.disabled = false; });
      }
    }
    const noPayment=kind==='new' && reservation && Number(reservation.membership_discount)===Number(reservation.base_fee);
    if(session?.user?.id !== window.ClubAuth?.current()?.user?.id) { selectMode(); return; }
    draft = {account:session?.user?.id,noPayment,submission: {p_proof:proof,p_id: reservation?.id ?? requestId, p_identifier: normalized, p_kind: kind, p_profile: data}};
    requestSummary.textContent = kind === 'new'
      ? data.fullName + ' · ' + data.email + ' · ' +
        (reservation ? 'Importe a transferir: ' + currency.format(reservation.base_fee - reservation.membership_discount) + '.' +
          (reservation.membership_discount > 0
            ? ' Como la inscripción ya está pagada, aplicamos ' + currency.format(reservation.membership_discount) + ' de descuento en tu cuota de socio.' : '') +
          (reservation.pending_installment_discount > 0
            ? ' Al validar la solicitud, se aplicará un ajuste de ' + currency.format(reservation.pending_installment_discount) + ' en la última cuota de la inscripción.' : '')
          : 'Cuota anual general: '+currency.format(membershipCampaign.membershipFee)+'.')
      : 'Renovación comprobada en el histórico de socios · Cuota anual general: '+currency.format(membershipCampaign.membershipFee)+'.';
    let conceptField=receiptStep.querySelector('[data-member-concept-name]');if(!conceptField){const label=document.createElement('label');label.dataset.memberConceptName='';label.textContent='Nombre y apellidos del socio para el concepto';const input=document.createElement('input');input.name='conceptName';input.type='text';input.maxLength=120;label.append(input);receiptStep.querySelector('#transferDetails').before(label);conceptField=label;}
    conceptField.hidden=kind!=='renew';const conceptName=conceptField.querySelector('input');conceptName.required=kind==='renew';conceptName.value='';
    const updateConcept=()=>{const bank=document.querySelector('#transferDetails');window.ClubTransfers.render(bank,window.ClubTransfers.concept({kind:'SOCIO',name:kind==='new'?data.fullName.trim():conceptName.value.trim(),season:membershipCampaign.season}));bank.querySelectorAll('button')[1].disabled=kind==='renew'&&!conceptName.value.trim();};conceptName.oninput=updateConcept;updateConcept();
    clearStatus();
    form.hidden = true;
    receiptStep.hidden = false;
    receiptStep.querySelector('h2').textContent=noPayment?'Revisar solicitud':'Revisar solicitud y adjuntar justificante';
    receiptStep.elements.receipt.required=!noPayment;
    receiptStep.elements.receipt.closest('label').hidden=!!noPayment;
    document.querySelector('#transferDetails').hidden=!!noPayment;
    if(noPayment)requestSummary.textContent+=' No necesitas hacer una transferencia ni adjuntar justificante.';
    if(reservation?.review_amount>0)requestSummary.textContent+=' El club revisará los '+currency.format(reservation.review_amount)+' que exceden la cuota.';
    (noPayment?receiptStep.elements.privacyRead:receiptStep.elements.receipt).focus();
  };
}
document.querySelector('#editRequest').onclick = selectMode;
receiptStep.onsubmit = async event => {
  event.preventDefault();
  if (!draft) return;
  const file = receiptStep.elements.receipt.files[0];
  statusMessage.hidden = false;
  statusMessage.dataset.kind = 'error';
  if (!draft.noPayment && !file?.size) {
    statusMessage.textContent = 'Selecciona un PDF, JPG o PNG.';
    return;
  }
  const controls = [...receiptStep.elements, ...choices];
  controls.forEach(control => { control.disabled = true; });
  statusMessage.textContent = 'Enviando solicitud…';
  statusMessage.dataset.kind = 'info';
  try {
    const encoded = draft.noPayment ? null : await window.ClubReceipts.read(file);
    const session = await window.ClubAuth?.getSession();
    if (!draft || session?.user?.id !== draft.account) throw Error('Ha cambiado la cuenta. Revisa la solicitud de nuevo.');
    const response = await fetch(api, {
      method: 'POST',
      headers: memberHeaders(session),
      body: JSON.stringify({...draft.submission, p_receipt: encoded, p_privacy: {version:membershipCampaign.privacyVersion, acknowledged:receiptStep.elements.privacyRead.checked}}),
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) {
      const failure = await response.json().catch(() => ({}));
      if(failure.code==='42501') throw Error('Vuelve a revisar la solicitud para confirmar tu correo.');
      if (failure.message === 'Formato de justificante no admitido' ||
          failure.message === 'Adjunta un justificante de hasta 5 MB') {
        throw Error('El archivo adjunto debe ser un PDF, JPG o PNG de hasta 5 MB.');
      }
      if(failure.code==='P0001'||failure.code==='23505') throw Error('No hemos podido validar los datos. Contacta con el club.');
      if (failure.code === 'PGRST202') throw Error('El envío de solicitudes aún no está habilitado en Supabase.');
      throw Error('No se pudo guardar la solicitud. Puedes volver a intentar el mismo envío.');
    }
    const reference = await response.json();
    if (typeof reference !== 'string' || !reference.startsWith('SOCIO-PRUEBA-')) {
      throw Error('No se pudo confirmar la recepción. Puedes volver a intentar el mismo envío.');
    }
    reviewRequestId = crypto.randomUUID();
    resetChallenge();
    profile.reset();
    renewal.reset();
    selectMode();
    statusMessage.hidden = false;
    statusMessage.textContent = 'Solicitud recibida. El club te enviará el carné cuando la valide.';
    statusMessage.dataset.kind = 'success';
  } catch (error) {
    statusMessage.dataset.kind = 'error';
    statusMessage.textContent = error instanceof TypeError || error.name === 'TimeoutError'
      ? 'No se pudo confirmar el envío. Revisa la conexión y vuelve a intentar el mismo envío.'
      : error.message || 'No se pudo leer el justificante. Selecciona el archivo de nuevo.';
  } finally {
    controls.forEach(control => { control.disabled = false; });
  }
};
selectMode();
