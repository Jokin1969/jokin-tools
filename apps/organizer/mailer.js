// ─── Organizer: envío de emails ────────────────────────────────────────────────
// Usa el SMTP del hub (las mismas variables que Re-memory). El texto de la
// plantilla se convierte en un HTML sencillo con la foto, un botón al enlace
// personal y, si el evento tiene fecha, la invitación de calendario (.ics).
const nodemailer = require('nodemailer');
const { buildIcs, surpriseText } = require('./messages');
const { photoPath } = require('./media');

let transport = null;

function smtpConfigured() { return !!(process.env.SMTP_USER && process.env.SMTP_PASS); }

function getTransport() {
  if (transport) return transport;
  if (!smtpConfigured()) {
    const e = new Error('El envío de emails no está configurado (faltan SMTP_USER / SMTP_PASS).'); e.status = 503; throw e;
  }
  transport = nodemailer.createTransport({
    pool: true, maxConnections: 2,
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === 'true',
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  return transport;
}

// Para los tests.
function setTransport(t) { transport = t; }

function getBaseUrl(req) {
  const env = (process.env.BASE_URL || '').trim().replace(/\/$/, '');
  if (env) return env;
  return req ? `${req.protocol}://${req.get('host')}` : 'http://localhost:3000';
}

function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// Texto plano → párrafos HTML con los enlaces clicables.
function textToHtml(text) {
  return String(text || '').split(/\n{2,}/).map(par => {
    const html = esc(par).replace(/https?:\/\/[^\s<]+[^\s<.,;:!?)]/g, u => `<a href="${u}" style="color:#C2410C;word-break:break-all;">${u}</a>`);
    return `<p style="margin:0 0 14px;">${html.replace(/\n/g, '<br>')}</p>`;
  }).join('');
}

function buildHtml({ event, text, personalLink, hasPhoto, surprise }) {
  const photo = hasPhoto
    ? `<img src="cid:organizer-photo" alt="" width="96" height="96" style="width:96px;height:96px;border-radius:50%;object-fit:cover;border:3px solid #fff;display:block;margin:0 auto 12px;">`
    : '';
  const button = personalLink
    ? `<p style="margin:22px 0 6px;text-align:center;"><a href="${esc(personalLink)}" style="display:inline-block;background:#EA580C;color:#fff;text-decoration:none;font-weight:700;padding:13px 26px;border-radius:999px;">Responder a la invitación</a></p>`
    : '';
  return `<!DOCTYPE html><html lang="es"><body style="margin:0;background:#FFF7ED;font-family:'Segoe UI',Arial,sans-serif;padding:28px 12px;">
  <table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
    <table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#fff;border-radius:18px;overflow:hidden;border:1px solid #FED7AA;">
      <tr><td style="background:linear-gradient(135deg,#F97316,#DB2777);padding:28px 28px 22px;text-align:center;color:#fff;">
        ${photo}
        <div style="font-size:22px;font-weight:800;line-height:1.25;">${esc(event.title)}</div>
      </td></tr>
      ${surprise ? `<tr><td style="padding:14px 30px;background:#FEF3C7;border-bottom:1px solid #FDE68A;color:#78350F;font-size:14px;line-height:1.5;font-weight:600;">${esc(surprise)}</td></tr>` : ''}
      <tr><td style="padding:28px 30px 18px;color:#1C1917;font-size:15px;line-height:1.6;">
        ${textToHtml(text)}
        ${button}
      </td></tr>
      <tr><td style="padding:14px 30px;background:#FFF7ED;text-align:center;font-size:12px;line-height:1.5;color:#9A3412;">Recibes este email porque estás en la lista de «${esc(event.title)}». Tus datos sólo se usan para organizar este evento; si no quieres recibir más mensajes o quieres que se borren, responde a este correo.</td></tr>
    </table>
  </td></tr></table></body></html>`;
}

async function sendEventEmail({ event, to, subject, text, personalLink, eventLink, attachIcs = true, replyTo, fromName, forOwner = false }) {
  const t = getTransport();
  const photo = photoPath(event.honoree_photo);
  const attachments = [];
  if (photo) attachments.push({ filename: 'foto.jpg', path: photo, cid: 'organizer-photo' });
  const ics = attachIcs ? buildIcs(event, { url: eventLink }) : null;
  if (ics) attachments.push({ filename: 'evento.ics', content: ics, contentType: 'text/calendar; charset=utf-8; method=PUBLISH' });

  // EMAIL_FROM puede venir como «"Nombre" <correo>»: sólo la dirección, el nombre es el del organizador.
  const rawFrom = process.env.EMAIL_FROM || process.env.SMTP_USER || '';
  const fromAddr = (/<([^>]+)>/.exec(rawFrom) || [])[1] || rawFrom;
  return t.sendMail({
    from: fromName ? { name: fromName, address: fromAddr } : fromAddr,
    to,
    replyTo: replyTo || undefined,
    subject,
    text,
    // La franja de sorpresa va aunque la plantilla no lleve {sorpresa}; al organizador no.
    html: buildHtml({ event, text, personalLink, hasPhoto: !!photo, surprise: forOwner ? '' : surpriseText(event) }),
    attachments,
  });
}

// ─── Aviso al organizador ──────────────────────────────────────────────────────
// Una ficha con todos los datos de la persona: cada fila [etiqueta, valor, enlace?].
// «Responder» le escribe a ella (replyTo), no al propio organizador.
function sendOwnerEmail({ event, to, replyTo, subject, heading, intro, rows = [], buttons = [], footer }) {
  const t = getTransport();
  const photo = photoPath(event.honoree_photo);
  const cell = 'padding:10px 0;border-bottom:1px solid #F5E6D8;vertical-align:top;';
  const table = rows.map(([label, value, href]) => `<tr>
      <td style="${cell}width:38%;color:#9A3412;font-size:13px;font-weight:700;">${esc(label)}</td>
      <td style="${cell}color:#1C1917;font-size:15px;">${href ? `<a href="${esc(href)}" style="color:#C2410C;text-decoration:none;font-weight:600;">${esc(value)}</a>` : esc(value).replace(/\n/g, '<br>')}</td>
    </tr>`).join('');
  const btns = buttons.filter(Boolean).map(b => `<a href="${esc(b.url)}" style="display:inline-block;margin:4px;background:${b.color || '#EA580C'};color:#fff;text-decoration:none;font-weight:700;padding:11px 20px;border-radius:999px;font-size:14px;">${esc(b.label)}</a>`).join('');
  const html = `<!DOCTYPE html><html lang="es"><body style="margin:0;background:#FFF7ED;font-family:'Segoe UI',Arial,sans-serif;padding:28px 12px;">
  <table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
    <table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#fff;border-radius:18px;overflow:hidden;border:1px solid #FED7AA;">
      <tr><td style="background:linear-gradient(135deg,#F97316,#DB2777);padding:24px 28px;color:#fff;">
        <table cellpadding="0" cellspacing="0"><tr>
          ${photo ? '<td style="padding-right:14px;"><img src="cid:organizer-photo" alt="" width="56" height="56" style="width:56px;height:56px;border-radius:50%;object-fit:cover;border:2px solid #fff;display:block;"></td>' : ''}
          <td><div style="font-size:12px;letter-spacing:.08em;text-transform:uppercase;opacity:.9;">${esc(event.title)}</div>
            <div style="font-size:22px;font-weight:800;line-height:1.25;margin-top:2px;">${esc(heading)}</div></td>
        </tr></table>
      </td></tr>
      <tr><td style="padding:22px 28px 6px;color:#1C1917;font-size:15px;line-height:1.55;">${textToHtml(intro)}
        <table width="100%" cellpadding="0" cellspacing="0" style="margin-top:4px;">${table}</table>
        ${btns ? `<p style="margin:20px 0 8px;text-align:center;">${btns}</p>` : ''}
      </td></tr>
      ${footer ? `<tr><td style="padding:14px 28px;background:#FFF7ED;text-align:center;font-size:14px;font-weight:700;color:#9A3412;">${esc(footer)}</td></tr>` : ''}
    </table>
  </td></tr></table></body></html>`;
  const text = [intro, '', ...rows.map(([l, v]) => `${l}: ${v}`), '', footer || ''].join('\n').trim();
  const rawFrom = process.env.EMAIL_FROM || process.env.SMTP_USER || '';
  const fromAddr = (/<([^>]+)>/.exec(rawFrom) || [])[1] || rawFrom;
  return t.sendMail({
    from: { name: 'Organizer', address: fromAddr }, to, replyTo: replyTo || undefined, subject, text, html,
    attachments: photo ? [{ filename: 'foto.jpg', path: photo, cid: 'organizer-photo' }] : [],
  });
}

module.exports = { smtpConfigured, sendEventEmail, sendOwnerEmail, setTransport, getBaseUrl, textToHtml };
