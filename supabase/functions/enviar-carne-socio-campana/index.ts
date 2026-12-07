import nodemailer from "npm:nodemailer@7";
import { PDFDocument, StandardFonts, rgb } from "npm:pdf-lib@1.17.1";
import { Buffer } from "node:buffer";

const origin = 'https://tienda-bm-pinto.pages.dev';
const cors = {
  'Access-Control-Allow-Origin': origin,
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
};
const reply = (status: number, message: string) => Response.json({message}, {status, headers: cors});

Deno.serve(async request => {
  if (request.headers.get('origin') !== origin) return reply(403, 'Abre el panel publicado.');
  if (request.method === 'OPTIONS') return new Response(null, {status: 204, headers: cors});
  if (request.method !== 'POST') return reply(405, 'Método no permitido.');
  const authorization = request.headers.get('authorization');
  const apikey = request.headers.get('apikey');
  if (!authorization || !apikey) return reply(401, 'Inicia sesión como administrador.');
  const body = await request.json().catch(() => null);
  const id = body?.id;
  if (typeof id !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) {
    return reply(400, 'Selecciona una solicitud de la campaña.');
  }
  if (Deno.env.get('MEMBERSHIP_CARD_CAMPAIGN_ENABLED') !== 'true') {
    return reply(503, 'El envío de carnés de campaña está desactivado.');
  }
  const user = Deno.env.get('ORDER_SMTP_USER');
  const pass = Deno.env.get('ORDER_SMTP_PASSWORD');
  const url = Deno.env.get('SUPABASE_URL');
  const storageKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!user || !pass || !url || !storageKey) {
    return reply(503, 'Falta configurar la validez del carné o el servidor de correo.');
  }

  let card;
  try {
    const response = await fetch(url + '/rest/v1/rpc/bm_pinto_membership_card_context_193', {
      method: 'POST', headers: {authorization, apikey, 'Content-Type': 'application/json'},
      body: JSON.stringify({p_id: id, p_test: false}), signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) return reply(403, 'No hay un carné validado para esta cuenta y campaña.');
    card = await response.json();
    const year = Number(String(card.season).slice(0, 4));
    if (!Number.isInteger(year) || year < 2000 || year > 2100 || card.season !== year + '/' + (year + 1) || card.valid_until !== (year + 1) + '-08-31' ||
      typeof card.full_name !== 'string' || !card.full_name.trim() ||
      typeof card.template !== 'string' || !/^[A-Za-z0-9_.-]+[.]pdf$/.test(card.template)) throw Error('Configuración de carné incorrecta');
  } catch { return reply(503, 'No se pudo consultar la campaña del carné.'); }
  const validity = new Intl.DateTimeFormat('es-ES', {day:'numeric', month:'long', year:'numeric', timeZone:'UTC'})
    .format(new Date(card.valid_until + 'T12:00:00Z'));

  const attempt = crypto.randomUUID();
  async function update(state: string) {
    const response = await fetch(url + '/rest/v1/rpc/bm_pinto_deliver_membership_card', {
      method: 'POST',
      headers: {authorization: authorization!, apikey: apikey!, 'Content-Type': 'application/json'},
      body: JSON.stringify({p_id: id, p_attempt: attempt, p_state: state}),
    });
    if (!response.ok) throw Error('No se pudo actualizar el estado.');
    return response.json();
  }
  let delivery;
  try {
    delivery = await update('sending');
  } catch {
    return reply(403, 'No se pudo acceder al envío con esta cuenta.');
  }
  const state = delivery?.state;
  if (state === 'sent') return reply(200, 'El carné ya se envió.');
  if (state !== 'claimed') return reply(409, state === 'unavailable'
    ? 'No hay una solicitud de campaña validada para este carné.'
    : 'Hay un envío en curso o por comprobar. Revisa el estado antes de reenviar.');

  let pdf: Uint8Array;
  try {
    const fullName = delivery.full_name;
    const recipient = delivery.recipient;
    if (typeof fullName !== 'string' || !fullName.trim() ||
      typeof recipient !== 'string' || !/^[^\s,;@<>"]+@[^\s,;@<>"]+\.[^\s,;@<>"]+$/.test(recipient)) {
      throw Error('Faltan los datos del socio');
    }
    const template = await fetch(url + '/storage/v1/object/authenticated/bm-pinto-plantillas-socios/' + encodeURIComponent(card.template), {
      headers: {apikey: storageKey, authorization: 'Bearer ' + storageKey},
    });
    if (!template.ok) throw Error('Plantilla no disponible');
    const document = await PDFDocument.load(await template.arrayBuffer());
    const page = document.getPage(0);
    const font = await document.embedFont(StandardFonts.HelveticaBold);
    const name = [...fullName.trim().slice(0, 120)].map(char => {
      try { font.encodeText(char); return char; } catch { return '?'; }
    }).join('');
    for (const [value, baseline] of [
      [name, 323], ['DOCUMENTO REGISTRADO', 352], [validity, 382],
    ] as const) {
      const size = Math.min(12, 222 / font.widthOfTextAtSize(value, 1));
      page.drawText(value, {font, size, x: 543 - font.widthOfTextAtSize(value, size) / 2,
        y: page.getHeight() - baseline, color: rgb(.13, .13, .13)});
    }
    pdf = await document.save();
  } catch {
    await update('failed').catch(() => null);
    return reply(503, 'No se pudo preparar el PDF. Comprueba la plantilla en Storage.');
  }

  try {
    const transport = nodemailer.createTransport({host: 'smtp.gmail.com', port: 465, secure: true,
      auth: {user, pass}, connectionTimeout: 10000, socketTimeout: 20000});
    const sent = await transport.sendMail({
      from: user, to: {name: '', address: delivery.recipient}, subject: 'Carné de socio ' + card.season + ' · Club Balonmano Pinto',
      text: 'Tu solicitud ha sido validada. Adjuntamos tu carné de socio del Club Balonmano Pinto.',
      attachments: [{filename: 'Carne-socio-' + card.season.replace('/', '-') + '.pdf', content: Buffer.from(pdf)}],
    });
    if (!sent.accepted?.length) throw Error('El servidor no confirmó la entrega');
    const recorded = await update('sent');
    if (recorded?.state !== 'sent') throw Error('No se pudo registrar el envío');
    return reply(200, 'Carné enviado al correo del socio.');
  } catch {
    await update('uncertain').catch(() => null);
    return reply(502, 'No se confirmó el envío. Revisa los registros del envío antes de reintentar.');
  }
});
