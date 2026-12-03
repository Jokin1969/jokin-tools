// ─── Organizer: textos, enlaces y calendario ───────────────────────────────────
// Funciones puras: plantillas con variables, teléfonos para WhatsApp, enlaces de
// Google Maps / Google Calendar y el fichero .ics. Sin base de datos ni red.

const TZ = 'Europe/Madrid';
const DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto',
  'septiembre', 'octubre', 'noviembre', 'diciembre'];

function parseIsoDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  return m ? { y: +m[1], mo: +m[2], d: +m[3] } : null;
}

// "2027-03-14" → "domingo 14 de marzo de 2027"
function longDate(iso) {
  const p = parseIsoDate(iso);
  if (!p) return '';
  const wd = new Date(Date.UTC(p.y, p.mo - 1, p.d)).getUTCDay();
  return `${DAYS[wd]} ${p.d} de ${MONTHS[p.mo - 1]} de ${p.y}`;
}

function validTime(t) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(t || '')); }

function timeRange(start, end) {
  if (validTime(start) && validTime(end)) return `de ${start} a ${end}`;
  if (validTime(start)) return `a las ${start}`;
  return '';
}

function placeText(ev) {
  return [ev.place_name, ev.place_address].map(s => String(s || '').trim()).filter(Boolean).join(', ');
}

function mapsQuery(ev) {
  return String(ev.place_address || ev.place_name || '').trim();
}

// El enlace que se manda: el que haya pegado el organizador o, si no, una búsqueda.
function mapsUrl(ev) {
  if (isHttpUrl(ev.maps_url)) return ev.maps_url.trim();
  const q = mapsQuery(ev);
  return q ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}` : '';
}

function mapsEmbedUrl(ev) {
  const q = mapsQuery(ev);
  return q ? `https://www.google.com/maps?q=${encodeURIComponent(q)}&output=embed` : '';
}

function isHttpUrl(s) {
  try { const u = new URL(String(s || '').trim()); return u.protocol === 'https:' || u.protocol === 'http:'; }
  catch { return false; }
}

function money(n) {
  if (n === null || n === undefined || n === '' || !Number.isFinite(Number(n))) return '';
  return `${Number(n).toLocaleString('es-ES', { maximumFractionDigits: 2 })} €`;
}

// ─── Teléfonos ─────────────────────────────────────────────────────────────────
// wa.me sólo acepta el número internacional en cifras, sin «+», espacios ni «00».
// Un móvil o fijo español de 9 cifras sin prefijo se entiende como +34.
function normalizePhone(raw) {
  let s = String(raw || '').trim();
  if (!s) return null;
  const plus = s.startsWith('+');
  let digits = s.replace(/\D/g, '');
  if (!plus && digits.startsWith('00')) digits = digits.slice(2);
  else if (!plus && digits.length === 9 && /^[6789]/.test(digits)) digits = '34' + digits;
  if (digits.length < 8 || digits.length > 15) return null;
  return digits;
}

function whatsappUrl(phone, text) {
  const n = normalizePhone(phone);
  if (!n) return null;
  return `https://wa.me/${n}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}

// Sin número: WhatsApp abre su selector de chats y se puede elegir un GRUPO.
function whatsappShareUrl(text) {
  return `https://wa.me/?text=${encodeURIComponent(text || '')}`;
}

function isEmail(s) { return /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(String(s || '').trim()); }

function mailtoUrl(email, subject, body) {
  const to = isEmail(email) ? String(email).trim() : '';
  const q = [];
  if (subject) q.push('subject=' + encodeURIComponent(subject));
  if (body) q.push('body=' + encodeURIComponent(body));
  return `mailto:${to}${q.length ? '?' + q.join('&') : ''}`;
}

function firstName(name) { return String(name || '').trim().split(/\s+/)[0] || ''; }

// «Una semana antes», «3 días antes»… entre la fecha real y la de la fiesta.
function daysBetween(fromIso, toIso) {
  const a = parseIsoDate(fromIso), b = parseIsoDate(toIso);
  if (!a || !b) return null;
  return Math.round((Date.UTC(b.y, b.mo - 1, b.d) - Date.UTC(a.y, a.mo - 1, a.d)) / 86400000);
}
function relativeWhen(days) {
  const n = Math.abs(days), dir = days > 0 ? 'antes' : 'después';
  const words = { 1: 'un día', 7: 'una semana', 14: 'dos semanas', 21: 'tres semanas' };
  return `${words[n] || `${n} días`} ${dir}`;
}

// La nota sobre la fecha (el cumpleaños es tal día, pero lo celebramos otro): sólo si
// el organizador la activa. Sin texto propio, una propuesta con las fechas puestas.
function dateNoteDefault(ev) {
  const who = firstName(ev.honoree_name) || 'la persona homenajeada';
  const real = longDate(ev.honoree_birthday);
  if (!real) return '';
  const diff = daysBetween(ev.event_date, ev.honoree_birthday);
  const when = diff ? `lo celebramos ${relativeWhen(diff)}` : 'lo celebramos otro día';
  const why = ev.is_surprise ? 'para que sea una auténtica sorpresa 😉' : 'para que pueda venir más gente';
  return `📅 Aunque el cumpleaños de ${who} es el ${real}, ${when} ${why}.`;
}
function dateNoteText(ev) {
  if (!ev || !ev.date_note_enabled) return '';
  return String(ev.date_note || '').trim() || dateNoteDefault(ev);
}

// El aviso de sorpresa: el texto propio del organizador o, si no puso ninguno, este.
// Vacío si el evento no es sorpresa (y entonces la línea {sorpresa} no sale).
function surpriseText(ev) {
  if (!ev || !ev.is_surprise) return '';
  const custom = String(ev.surprise_note || '').trim();
  if (custom) return custom;
  const who = firstName(ev.honoree_name) || 'La persona homenajeada';
  return `🤫 ¡Es una sorpresa! ${who} no sabe nada. Por favor, no le digas ni le insinúes nada, y cuidado con lo que pones en redes, grupos o calendarios compartidos donde pueda verlo.`;
}

// ─── Horario del evento ────────────────────────────────────────────────────────
// Devuelve inicio y fin como "YYYYMMDDTHHMMSS" (hora local de Madrid) o, sin hora,
// como día completo "YYYYMMDD". Si el fin es anterior al inicio, acaba al día siguiente.
function pad(n) { return String(n).padStart(2, '0'); }
function ymd(y, mo, d) { return `${y}${pad(mo)}${pad(d)}`; }
function addDays(p, k) {
  const dt = new Date(Date.UTC(p.y, p.mo - 1, p.d + k));
  return { y: dt.getUTCFullYear(), mo: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
}

function eventSpan(ev) {
  const p = parseIsoDate(ev.event_date);
  if (!p) return null;
  if (!validTime(ev.start_time)) {
    const n = addDays(p, 1);
    return { allDay: true, start: ymd(p.y, p.mo, p.d), end: ymd(n.y, n.mo, n.d) };
  }
  const [sh, sm] = ev.start_time.split(':').map(Number);
  let endDay = p, eh, em;
  if (validTime(ev.end_time)) {
    [eh, em] = ev.end_time.split(':').map(Number);
    if (eh * 60 + em <= sh * 60 + sm) endDay = addDays(p, 1);
  } else {
    const total = sh * 60 + sm + 180;              // sin hora de fin: tres horas
    if (total >= 1440) endDay = addDays(p, 1);
    eh = Math.floor((total % 1440) / 60); em = total % 60;
  }
  return {
    allDay: false,
    start: `${ymd(p.y, p.mo, p.d)}T${pad(sh)}${pad(sm)}00`,
    end: `${ymd(endDay.y, endDay.mo, endDay.d)}T${pad(eh)}${pad(em)}00`,
  };
}

// Hora de Madrid «ingenua» ('YYYY-MM-DDTHH:MM') → instante UTC en ISO.
function madridOffsetMinutes(utcMs) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(utcMs)).map(x => [x.type, x.value]));
  return (Date.UTC(+p.year, p.month - 1, +p.day, +p.hour, +p.minute) - utcMs) / 60000;
}
function madridToUtcIso(local) {
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})$/.exec(local) || /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})()$/.exec(local);
  if (!m) return '';
  const naive = Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5]);
  const utc = naive - madridOffsetMinutes(naive - madridOffsetMinutes(naive) * 60000) * 60000;
  return new Date(utc).toISOString().replace('.000Z', 'Z');
}

// Outlook (web) abre un evento nuevo ya relleno.
function outlookCalendarUrl(ev, link) {
  const span = eventSpan(ev);
  if (!span) return '';
  const q = new URLSearchParams({ path: '/calendar/action/compose', rru: 'addevent', subject: ev.title || 'Evento' });
  if (span.allDay) {
    q.set('startdt', `${span.start.slice(0, 4)}-${span.start.slice(4, 6)}-${span.start.slice(6, 8)}`);
    q.set('enddt', `${span.end.slice(0, 4)}-${span.end.slice(4, 6)}-${span.end.slice(6, 8)}`);
    q.set('allday', 'true');
  } else {
    q.set('startdt', madridToUtcIso(span.start));
    q.set('enddt', madridToUtcIso(span.end));
  }
  const body = [ev.summary, link].filter(Boolean).join('\n\n');
  if (body) q.set('body', body);
  const loc = placeText(ev);
  if (loc) q.set('location', loc);
  return `https://outlook.office.com/calendar/0/deeplink/compose?${q.toString()}`;
}

function googleCalendarUrl(ev, link) {
  const span = eventSpan(ev);
  if (!span) return '';
  const q = new URLSearchParams({ action: 'TEMPLATE', text: ev.title || 'Evento', dates: `${span.start}/${span.end}` });
  if (!span.allDay) q.set('ctz', TZ);
  const details = [ev.summary, link].filter(Boolean).join('\n\n');
  if (details) q.set('details', details);
  const loc = placeText(ev);
  if (loc) q.set('location', loc);
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}

// ─── .ics ──────────────────────────────────────────────────────────────────────
function icsEscape(s) {
  return String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

// RFC 5545: líneas de 75 octetos como mucho, continuadas con CRLF + espacio.
function icsFold(line) {
  const out = [];
  let cur = '', bytes = 0;
  for (const ch of line) {
    const b = Buffer.byteLength(ch);
    if (bytes + b > (out.length ? 74 : 75)) { out.push(cur); cur = ''; bytes = 0; }
    cur += ch; bytes += b;
  }
  out.push(cur);
  return out.join('\r\n ');
}

const VTIMEZONE_MADRID = [
  'BEGIN:VTIMEZONE', `TZID:${TZ}`,
  'BEGIN:DAYLIGHT', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0200', 'TZNAME:CEST',
  'DTSTART:19700329T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'END:DAYLIGHT',
  'BEGIN:STANDARD', 'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0100', 'TZNAME:CET',
  'DTSTART:19701025T030000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'END:STANDARD',
  'END:VTIMEZONE',
];

function buildIcs(ev, { uid, url, now = new Date() } = {}) {
  const span = eventSpan(ev);
  if (!span) return null;
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const desc = [ev.summary, ev.details, url].filter(Boolean).join('\n\n');
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Jokin\'s Tools//Organizer//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    ...(span.allDay ? [] : VTIMEZONE_MADRID),
    'BEGIN:VEVENT',
    `UID:${uid || `organizer-${ev.id}`}@jokin-tools`,
    `DTSTAMP:${stamp}`,
    span.allDay ? `DTSTART;VALUE=DATE:${span.start}` : `DTSTART;TZID=${TZ}:${span.start}`,
    span.allDay ? `DTEND;VALUE=DATE:${span.end}` : `DTEND;TZID=${TZ}:${span.end}`,
    `SUMMARY:${icsEscape(ev.title || 'Evento')}`,
  ];
  if (desc) lines.push(`DESCRIPTION:${icsEscape(desc)}`);
  const loc = placeText(ev);
  if (loc) lines.push(`LOCATION:${icsEscape(loc)}`);
  if (url) lines.push(`URL:${url}`);
  lines.push('END:VEVENT', 'END:VCALENDAR');
  return lines.map(icsFold).join('\r\n') + '\r\n';
}

// ─── Plantillas ────────────────────────────────────────────────────────────────
// Variables disponibles, con lo que significan (la interfaz enseña esta lista).
const VARIABLES = [
  ['nombre', 'Nombre de pila del invitado'],
  ['nombre_completo', 'Nombre y apellidos del invitado'],
  ['relacion', 'Su relación con la persona homenajeada'],
  ['homenajeado', 'De quién es el evento'],
  ['evento', 'Título del evento'],
  ['sorpresa', 'Aviso de que es una sorpresa (sólo si lo es)'],
  ['nota_fecha', 'Nota sobre la fecha real del cumpleaños (si está activada)'],
  ['resumen', 'Descripción breve'],
  ['detalles', 'En qué consiste el evento'],
  ['fecha', 'Fecha en letra'],
  ['hora', 'Horario'],
  ['lugar', 'Sitio y dirección'],
  ['mapa', 'Enlace a Google Maps'],
  ['calendario', 'Enlace para añadirlo a Google Calendar'],
  ['enlace', 'Enlace personal del invitado (confirmar, regalo, votar)'],
  ['enlace_evento', 'Página pública del evento (para grupos)'],
  ['regalo', 'Qué se va a regalar'],
  ['importe', 'Aportación sugerida al regalo'],
  ['fecha_limite', 'Fecha límite para confirmar'],
  ['organizador', 'Tu nombre'],
];

function templateVars(ev, attendee, { baseUrl = '', organizer = '' } = {}) {
  const base = String(baseUrl || '').replace(/\/$/, '');
  const eventLink = ev.public_token ? `${base}/organizer/e/${ev.public_token}` : '';
  const personal = attendee && attendee.token ? `${base}/organizer/i/${attendee.token}` : eventLink;
  return {
    nombre: attendee ? (attendee.first_name || firstName(attendee.name)) : '',
    nombre_completo: attendee ? String(attendee.name || '').trim() : '',
    relacion: attendee ? String(attendee.relationship || '').trim() : '',
    homenajeado: ev.honoree_name || '',
    evento: ev.title || '',
    sorpresa: surpriseText(ev),
    nota_fecha: dateNoteText(ev),
    resumen: ev.summary || '',
    detalles: ev.details || '',
    fecha: longDate(ev.event_date),
    hora: timeRange(ev.start_time, ev.end_time),
    lugar: placeText(ev),
    mapa: mapsUrl(ev),
    calendario: googleCalendarUrl(ev, eventLink),
    enlace: personal,
    enlace_evento: eventLink,
    regalo: ev.gift_enabled ? (ev.gift_description || '') : '',
    importe: ev.gift_enabled ? money(ev.gift_suggested_amount) : '',
    fecha_limite: longDate(ev.rsvp_deadline),
    organizador: organizer || '',
  };
}

// {variable} → valor. Una línea con una variable que sale vacía no aparece: así
// «📍 {lugar}» desaparece si aún no hay sitio, en vez de quedarse cojo.
function render(text, vars) {
  return String(text || '').split('\n').map(line => {
    let empty = false;
    const out = line.replace(/\{([a-z_]+)\}/g, (m, k) => {
      if (!(k in vars)) return m;
      const v = String(vars[k] == null ? '' : vars[k]);
      if (!v.trim()) empty = true;
      return v;
    });
    return empty ? null : out;
  }).filter(l => l !== null).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

const DEFAULT_TEMPLATES = [
  {
    kind: 'invitacion', name: 'Invitación',
    subject: '🎉 {evento}',
    body: `¡Hola {nombre}!

{sorpresa}

Estamos organizando una celebración: {evento}.
{resumen}

📅 {fecha}
🕗 {hora}
📍 {lugar}

¿Te apuntas? Confírmalo aquí:
{enlace}

Si viene alguien contigo, que se apunte también con su nombre en este enlace:
{enlace_evento}

Confirma antes del {fecha_limite}.

¡Un abrazo!
{organizador}`,
  },
  {
    kind: 'regalo', name: 'Regalo',
    subject: '🎁 Regalo para {homenajeado}',
    body: `Hola {nombre}:

{sorpresa}

Estamos preparando un regalo para {homenajeado}: {regalo}.
La aportación sugerida es de {importe} por persona.

¿Quieres participar? Dínoslo (y con cuánto) aquí:
{enlace}

¡Gracias!
{organizador}`,
  },
  {
    kind: 'info', name: 'Información del evento',
    subject: '📍 Todo lo que necesitas saber: {evento}',
    body: `Hola {nombre}:

{sorpresa}

Te recordamos los detalles de {evento}:

📅 {fecha}
🕗 {hora}
📍 {lugar}
🗺️ Cómo llegar: {mapa}

{detalles}

Añádelo a tu calendario: {calendario}

Tus datos y tu confirmación: {enlace}

¡Nos vemos!
{organizador}`,
  },
  {
    kind: 'recordatorio', name: 'Recordatorio (sin confirmar)',
    subject: '⏰ ¿Vienes a {evento}?',
    body: `Hola {nombre}:

{sorpresa}

Aún no sabemos si podrás venir a {evento} ({fecha}).
Confírmanos lo antes posible, aunque sea para decir que no:
{enlace}

¡Gracias!
{organizador}`,
  },
  {
    kind: 'gracias', name: 'Gracias',
    subject: '💛 ¡Gracias por venir!',
    body: `¡Hola {nombre}!

Muchas gracias por formar parte de {evento}. ¡Fue genial!

Un abrazo,
{organizador}`,
  },
];

// La plantilla del Doodle: se crea en el evento la primera vez que se monta uno.
const DOODLE_TEMPLATE = {
  kind: 'doodle', name: 'Doodle: ¿qué día te viene bien?',
  subject: '📅 ¿Qué día te viene mejor? {evento}',
  body: `¡Hola {nombre}!

{sorpresa}

Estamos buscando el mejor día para {evento}. ¿Cuándo puedes tú?

Entra en tu enlace y toca cada opción: una vez, puedo; dos, tal vez; tres, no puedo. Después, «Guardar mi disponibilidad»:
{enlace}

¡Gracias!
{organizador}`,
};

module.exports = {
  DOODLE_TEMPLATE, outlookCalendarUrl, madridToUtcIso,
  TZ, VARIABLES, DEFAULT_TEMPLATES,
  longDate, timeRange, validTime, placeText, mapsUrl, mapsEmbedUrl, isHttpUrl, money,
  normalizePhone, whatsappUrl, whatsappShareUrl, isEmail, mailtoUrl, firstName,
  eventSpan, googleCalendarUrl, buildIcs, icsFold, templateVars, render, surpriseText, dateNoteText, dateNoteDefault, relativeWhen,
};
