// El aviso por correo: «ya puedes empezar a escribir». Lleva lo que hay que
// leer antes de pulsar y, por persona, un botón que apunta el envío y abre
// WhatsApp con el mensaje escrito. Nada sale solo: quien envía es quien pulsa.

const nodemailer = require('nodemailer');
const d = require('./db');
const L = require('./logica');
const { testigo } = require('./testigo');
const authStore = require('../auth/store');

let transporte = null;
function smtpConfigurado() { return !!(process.env.SMTP_USER && process.env.SMTP_PASS); }
function obtenerTransporte() {
  if (transporte) return transporte;
  if (!smtpConfigurado()) throw Object.assign(new Error('El envío de correo no está configurado (faltan SMTP_USER / SMTP_PASS).'), { status: 503 });
  transporte = nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === 'true',
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
  });
  return transporte;
}
// Para los tests.
function ponerTransporte(t) { transporte = t; }

const MAX_TARJETAS = 15;

function baseUrl() {
  return (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
}
const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const TONO = { personal: 'Muy personal', cercano: 'Cercano', general: 'General' };

function asunto(ocasion, pendientes) {
  if (ocasion.tipo === 'cumple') {
    if (pendientes.length === 1) {
      const p = pendientes[0];
      return `Cumpleaños de ${p.nombre} ${p.apellidos}`.trim() + (p.edad != null ? ` (${p.edad})` : '');
    }
    return `Hoy cumplen años ${pendientes.length} personas`;
  }
  return `${ocasion.nombre}: ya puedes empezar a escribir (${pendientes.length})`;
}

function construir(ocasion, fecha, destinatarios) {
  const pendientes = destinatarios.filter((x) => !x.enviado);
  const hechos = destinatarios.length - pendientes.length;
  const tanda = `${baseUrl()}/recordatorios/#tanda=${ocasion.id}&fecha=${fecha.iso}`;
  const boton = (href, texto, color) =>
    `<a href="${esc(href)}" style="display:inline-block;background:${color};color:#fff;text-decoration:none;font-weight:600;padding:11px 18px;border-radius:8px;font-size:15px">${esc(texto)}</a>`;

  let cuerpo = '';
  if (pendientes.length <= MAX_TARJETAS) {
    cuerpo = pendientes.map((p) => {
      const edad = p.edad != null ? ` · cumple ${p.edad}${L.esRedondo(p.edad) ? (p.edad === 18 ? ' 🎉 mayoría de edad' : ' 🎉 cambia de década') : ''}` : '';
      const nota = p.notas ? `<div style="background:#FFF4D6;border-left:3px solid #C8860A;padding:8px 10px;margin:8px 0;font-size:14px"><b>Antes de escribirle:</b> ${esc(p.notas)}</div>` : '';
      const url = (ruta) => `${baseUrl()}/recordatorios/${ruta}/${testigo(ocasion.id, p.id, fecha.anio)}`;
      const caja = (texto) => `<div style="background:#F2EDE3;border-radius:8px;padding:10px 12px;margin:8px 0;font-size:15px;color:#1A2535;white-space:pre-wrap">${esc(texto)}</div>`;
      const raya = 'border-top:1px dashed #D4C9B5;margin-top:14px;padding-top:12px';
      const caminos = [];
      if (p.tieneWhatsapp) {
        caminos.push(`${p.via || p.grupo ? '<div style="font-size:13px;color:#5A6D82">Directamente:</div>' : ''}${caja(p.texto)}${boton(url('enviar'), `Enviar a ${p.nombre}`, '#1FA855')}`);
      }
      if (p.via && p.via.wa) {
        caminos.push(`<div style="font-size:13px;color:#5A6D82">A través de <b>${esc(p.via.nombre)}</b>${p.via.relacion ? ` (${esc(p.via.relacion)})` : ''}, para que se lo transmita:</div>${caja(p.via.texto)}${boton(url('enviar-via'), `Enviar a ${p.via.nombre}`, '#1FA855')}`);
      }
      if (p.grupo) {
        caminos.push(`<div style="font-size:13px;color:#5A6D82">En el grupo <b>${esc(p.grupo.nombre)}</b>:</div>${caja(p.grupo.texto)}${boton(url('enviar-grupo'), 'Enviar al grupo', '#1B6CA8')}
          <div style="font-size:12px;color:#8A8170;margin-top:6px">Se abre WhatsApp con el mensaje escrito; el grupo lo eliges tú allí.</div>`);
      }
      if (!caminos.length) caminos.push(`<span style="color:#A0522D;font-size:14px">No tiene teléfono: escríbele desde la app.</span>`);
      return `<div style="background:#fff;border:1px solid #D4C9B5;border-radius:10px;padding:16px;margin:0 0 14px 0">
        <div style="font-size:18px;font-weight:600;color:#1A2535">${esc(p.nombre)} ${esc(p.apellidos)}</div>
        <div style="font-size:13px;color:#5A6D82">Tono: ${TONO[p.tono] || p.tono}${edad}</div>
        ${nota}
        ${caminos.map((c, k) => `<div style="${k ? raya : 'margin-top:10px'}">${c}</div>`).join('')}
      </div>`;
    }).join('');
  } else {
    cuerpo = `<p style="font-size:16px;color:#1A2535">Son <b>${pendientes.length} personas</b>. Abre la tanda y ve una a una: verás el mensaje de cada cual, podrás cambiarlo y lo envías tú.</p>`;
  }

  const html = `<div style="background:#ECEAE6;padding:24px 12px;font-family:Georgia,serif">
    <div style="max-width:560px;margin:0 auto">
      <h1 style="font-size:22px;color:#1A2535;margin:0 0 6px 0">${esc(ocasion.nombre)}</h1>
      <p style="font-size:15px;color:#5A6D82;margin:0 0 18px 0">Ya puedes empezar a escribir. ${pendientes.length} por enviar${hechos ? `, ${hechos} ya hechos` : ''}.</p>
      ${cuerpo}
      <p style="margin:18px 0 0 0">${boton(tanda, 'Abrir la tanda en Recordatorios', '#1B6CB0')}</p>
      <p style="font-size:12px;color:#8A8A8A;margin-top:22px">Recordatorios · Jokin's Tools. Nada se envía solo: cada mensaje sale cuando tú lo mandas desde WhatsApp.</p>
    </div></div>`;

  const texto = `${ocasion.nombre}: ya puedes empezar a escribir. ${pendientes.length} por enviar.\n` +
    pendientes.slice(0, MAX_TARJETAS).map((p) => `- ${p.nombre} ${p.apellidos}`).join('\n') + `\n\n${tanda}`;

  return { asunto: asunto(ocasion, pendientes), html, texto, pendientes: pendientes.length };
}

// A dónde va el aviso: la dirección puesta en Ajustes o, si no, la de la cuenta.
function destino(uid) {
  const propia = d.ajuste(uid, 'email_to', '');
  if (propia) return propia;
  const u = authStore.getUserById(uid);
  return (u && u.email) || '';
}

async function enviarAviso(uid, ocasion, fecha, destinatarios) {
  const para = destino(uid);
  if (!para) throw Object.assign(new Error('No hay dirección para el aviso: ponla en Ajustes.'), { status: 400 });
  const m = construir(ocasion, fecha, destinatarios);
  await obtenerTransporte().sendMail({
    from: process.env.EMAIL_FROM || process.env.SMTP_USER, to: para, subject: m.asunto, html: m.html, text: m.texto
  });
  return m;
}

module.exports = { construir, enviarAviso, destino, asunto, smtpConfigurado, ponerTransporte };
