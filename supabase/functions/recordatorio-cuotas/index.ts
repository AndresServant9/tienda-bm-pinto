// Crear la Edge Function «recordatorio-cuotas» con este archivo como index.ts.
// verify_jwt=false: la entrada se autentica mediante REGISTRATION_REMINDER_CRON_SECRET.
// Solo el servicio lee destinatarios y cuotas; nunca se aceptan del cuerpo HTTP.
import nodemailer from "npm:nodemailer@7";

const portal = 'https://tienda-bm-pinto.pages.dev/mis-inscripciones';
const emailPattern = /^[^\s,;@<>"]+@[^\s,;@<>"]+\.[^\s,;@<>"]+$/;
const euro = new Intl.NumberFormat('es-ES', {style: 'currency', currency: 'EUR'});
export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
}
export function reminderEmail(items) {
  const lines = items.map(item => {
    const names = Array.isArray(item.player_names) && item.player_names.length
      ? item.player_names.join(' · ') : 'Inscripción del club';
    const date = String(item.due_on).split('-').reverse().join('/');
    return (item.season ? '[' + item.season + '] ' : '') + names + ' — ' + item.payment_label + ' — Vencimiento ' + date + ' — ' + euro.format(Number(item.amount));
  });
  const total = euro.format(items.reduce((sum, item) => sum + Math.round(Number(item.amount) * 100), 0) / 100);
  return {
    subject: 'Recordatorio de cuotas · Club Balonmano Pinto',
    text: ['Hola,', '', 'Estas cuotas pendientes vencen dentro de 7 días:', ...lines.map(line => '• ' + line),
      '', 'Total de las cuotas de este aviso: ' + total, '',
      'Puedes consultar el estado de tus cuotas y adjuntar los justificantes en Mis inscripciones:', portal,
      '', 'Si acabas de realizar la transferencia, sube el justificante desde tu cuenta para que podamos revisarlo.',
      '', 'Club Balonmano Pinto'].join('\n'),
    html: '<!doctype html><html lang="es"><meta charset="utf-8"><body style="font-family:Arial,sans-serif;color:#242424;line-height:1.6">' +
      '<h2>Club Balonmano Pinto</h2><p>Hola,</p><p>Estas cuotas pendientes vencen dentro de <strong>7 días</strong>:</p><ul>' +
      lines.map(line => '<li>' + escapeHtml(line) + '</li>').join('') + '</ul><p><strong>Total de las cuotas de este aviso: ' +
      escapeHtml(total) + '</strong></p><p><a style="display:inline-block;background:#a60832;color:white;padding:12px 18px;border-radius:7px;text-decoration:none" href="' +
      portal + '">Ver mis inscripciones</a></p><p>Si acabas de realizar la transferencia, sube el justificante desde tu cuenta para que podamos revisarlo.</p></body></html>',
  };
}
const reply = (status, data) => Response.json(data, {status, headers: {'Cache-Control':'no-store'}});
export function deliveryFailureState(error) {
  const code = Number(error?.responseCode);
  // Un rechazo SMTP explícito no es un envío aceptado. Un timeout puede serlo.
  return code >= 400 && code <= 599 ? 'failed' : 'uncertain';
}

Deno.serve(async request => {
  if (request.method !== 'POST') return reply(405, {message:'Método no permitido.'});
  const secret = Deno.env.get('REGISTRATION_REMINDER_CRON_SECRET');
  if (!secret || secret.length < 32 || request.headers.get('x-reminder-cron-secret') !== secret) {
    return reply(401, {message:'Acceso no autorizado.'});
  }
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const user = Deno.env.get('ORDER_SMTP_USER');
  const pass = Deno.env.get('ORDER_SMTP_PASSWORD');
  if (!url || !serviceKey || !emailPattern.test(user || '') || !pass) {
    return reply(503, {message:'Falta configurar la base de datos o el servidor de correo.'});
  }
  async function rpc(name, data = {}) {
    const response = await fetch(url + '/rest/v1/rpc/' + name, {
      method:'POST', headers:{apikey:serviceKey,Authorization:'Bearer ' + serviceKey,'Content-Type':'application/json'},
      body:JSON.stringify(data), signal:AbortSignal.timeout(10000),
    });
    if (!response.ok) throw Error('No se pudo completar la operación de avisos.');
    return response.json();
  }
  const mailer = nodemailer.createTransport({host:'smtp.gmail.com',port:465,secure:true,
    connectionTimeout:8000,greetingTimeout:8000,socketTimeout:10000,auth:{user,pass}});
  const input = await request.json().catch(() => ({}));
  if (input?.dry_run === true) {
    try {
      const rows = await rpc('bm_pinto_preview_registration_reminders');
      await mailer.verify();
      return reply(200, {message:'Conexión y SMTP comprobados. No se han enviado correos.',
        families:new Set(rows.map(row => row.recipient)).size,installments:rows.length});
    } catch {
      return reply(503, {message:'No se pudo verificar la configuración. No se han enviado correos.'});
    } finally { mailer.close(); }
  }
  const start = Date.now();
  const stats = {sent:0,failed:0,uncertain:0,cancelled:0};
  let active = null;
  let smtpStarted = false;
  let smtpAccepted = false;
  try {
    for (let count=0;count<10 && Date.now()-start<35000;count++) {
      active = await rpc('bm_pinto_claim_registration_reminder');
      if (!active) break;
      smtpStarted = false;
      smtpAccepted = false;
      const payload = await rpc('bm_pinto_registration_reminder_payload', {p_id:active.id,p_attempt:active.attempt_id});
      if (!payload) { stats.cancelled++; active=null; continue; }
      if (!emailPattern.test(payload.recipient) || !Array.isArray(payload.items) || !payload.items.length) {
        throw Error('Destinatario o cuotas no disponibles.');
      }
      const message = reminderEmail(payload.items);
      let state = 'sent';
      let errorText = null;
      try {
        smtpStarted = true;
        const delivered = await mailer.sendMail({from:{name:'Club Balonmano Pinto',address:user},
          to:payload.recipient,replyTo:user,...message});
        smtpAccepted = Boolean(delivered.accepted?.some(address =>
          String(address).trim().toLowerCase() === payload.recipient.toLowerCase()));
        if (!smtpAccepted) {state='failed';errorText='El servidor no aceptó el destinatario.';}
      } catch(error) {
        state=deliveryFailureState(error);
        errorText=state==='failed' ? 'El servidor SMTP rechazó el mensaje.' : 'Resultado SMTP sin confirmar; revisar antes de reenviar.';
      }
      const saved = await rpc('bm_pinto_finish_registration_reminder', {
        p_id:active.id,p_attempt:active.attempt_id,p_state:state,p_error:errorText,
      });
      if (!saved) throw Error('No se pudo confirmar el resultado del aviso.');
      stats[state]++;
      active=null;
    }
    return reply(200, {message:'Ejecución de recordatorios terminada.',...stats});
  } catch {
    if (active) {
      // Si SMTP ya aceptó, solo completar el registro: nunca volver a enviar.
      const state=smtpAccepted ? 'sent' : smtpStarted ? 'uncertain' : 'failed';
      await rpc('bm_pinto_finish_registration_reminder', {p_id:active.id,p_attempt:active.attempt_id,
        p_state:state,p_error:state==='sent' ? null : 'Ejecución interrumpida; comprobar el resultado.'}).catch(() => {});
    }
    return reply(503, {message:'La ejecución no terminó. Consulta el estado de los avisos antes de reintentarlos.',...stats});
  } finally { mailer.close(); }
});
