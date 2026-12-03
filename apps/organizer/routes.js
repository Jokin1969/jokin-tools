// ─── Organizer: rutas ──────────────────────────────────────────────────────────
// Se monta SIN puerta en server.js porque tiene dos públicos:
//   · invitados, sin cuenta: la página del evento (/e/:token) y su enlace personal
//     (/i/:token). Las rutas públicas van primero y sólo dejan ver/tocar lo suyo.
//   · el organizador: todo lo demás, detrás de requireApp('organizer').
const express = require('express');
const path = require('path');
const multer = require('multer');
const db = require('./db');
const msg = require('./messages');
const mailer = require('./mailer');
const media = require('./media');
const { requireApp } = require('../auth/middleware');
const { rateLimit } = require('../auth/rate-limit');
const authStore = require('../auth/store');
const DC = require('./public/doodle-core');

const router = express.Router();
const PUB = path.join(__dirname, 'public');
const json = express.json({ limit: '200kb' });
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024 } });
const guestLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 40, message: 'Demasiadas peticiones. Espera unos minutos.' });
const signupLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 30, message: 'Demasiadas inscripciones desde aquí. Espera unos minutos.' });

function fail(res, err) {
  const status = err && err.status ? err.status : 500;
  if (status >= 500) console.error('[organizer]', err);
  res.status(status).json({ error: status >= 500 && process.env.NODE_ENV === 'production' ? 'Error interno.' : err.message });
}

// La CSP del hub más el mapa de Google embebido.
function withMapsCsp(req, res, next) {
  res.set('Content-Security-Policy', [
    "default-src 'self'", "img-src 'self' data: blob: https:",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com", "font-src 'self' https://fonts.gstatic.com",
    "script-src 'self' 'unsafe-inline'", "connect-src 'self'",
    'frame-src https://www.google.com https://maps.google.com',
    "object-src 'none'", "base-uri 'self'", "frame-ancestors 'self'",
  ].join('; '));
  next();
}

function organizerName(userId) {
  const u = authStore.getUserById(userId);
  return u ? (u.name || u.email) : '';
}

// Lo que ve un invitado: el nombre, nunca el email de la cuenta.
function publicOrganizerName(userId) {
  const u = authStore.getUserById(userId);
  return (u && u.name && u.name.trim()) || null;
}

// Lo que un invitado puede ver del evento: nada del organizador ni de los demás.
function publicEvent(ev, baseUrl) {
  const link = `${baseUrl}/organizer/e/${ev.public_token}`;
  return {
    type: ev.type, title: ev.title, honoree_name: ev.honoree_name, honoree_age: ev.honoree_age,
    photo: ev.honoree_photo ? `/organizer/photo/${ev.public_token}` : null,
    summary: ev.summary, details: ev.details,
    event_date: ev.event_date, date_text: msg.longDate(ev.event_date), time_text: msg.timeRange(ev.start_time, ev.end_time),
    place_name: ev.place_name, place_address: ev.place_address,
    maps_url: msg.mapsUrl(ev), maps_embed: msg.mapsEmbedUrl(ev),
    calendar_url: msg.googleCalendarUrl(ev, link),
    outlook_url: msg.outlookCalendarUrl(ev, link),
    ics_url: msg.eventSpan(ev) ? `/organizer/e/${ev.public_token}/calendario.ics` : null,
    rsvp_deadline_text: msg.longDate(ev.rsvp_deadline),
    surprise_text: msg.surpriseText(ev) || null,
    date_note_text: msg.dateNoteText(ev) || null,
    gift_enabled: !!ev.gift_enabled, gift_description: ev.gift_description,
    gift_suggested_amount: ev.gift_suggested_amount, gift_suggested_text: msg.money(ev.gift_suggested_amount),
    allow_signup: !!ev.allow_signup, show_guest_list: !!ev.show_guest_list,
    signup_groups: db.signupGroups(ev),
    organizer: publicOrganizerName(ev.user_id), consent_version: db.CONSENT_VERSION,
    public_url: link,
  };
}

function guestSummary(ev) {
  const s = db.stats(ev.id);
  return {
    people: s.people,
    guests: ev.show_guest_list ? db.guestList(ev.id).map(g => ({ name: g.name, group: g.group_name })) : null,
  };
}

// Aviso al organizador: nunca debe tumbar la petición del invitado.
function notifyOwner(ev, subject, text) {
  if (!ev.notify_owner || !mailer.smtpConfigured()) return;
  const owner = authStore.getUserById(ev.user_id);
  if (!owner || !owner.email) return;
  mailer.sendEventEmail({ event: ev, to: owner.email, subject, text, attachIcs: false, forOwner: true })
    .catch(e => console.error('[organizer] aviso al organizador fallido:', e.message));
}

// La ficha completa de una persona al organizador (al apuntarse o al cambiar su
// respuesta). Como notifyOwner: nunca tumba la petición del invitado.
function ownerNotice(req, ev, a, { subject, heading, intro }) {
  if (!ev.notify_owner || !mailer.smtpConfigured()) return;
  const owner = authStore.getUserById(ev.user_id);
  if (!owner || !owner.email) return;
  const s = db.stats(ev.id);
  const rsvp = { yes: '🎉 Sí, viene', no: '😢 No puede venir', maybe: '🤔 Aún no lo sabe', pending: 'Sin responder' };
  const gift = { yes: '🙌 Participa', no: 'No participa', pending: 'Sin responder' };
  const tel = a.phone ? `tel:${String(a.phone).replace(/[^\d+]/g, '')}` : null;
  const rows = [
    ['Nombre', a.first_name], ['Apellidos', a.last_name],
    ['Móvil', a.phone, tel], ['Email', a.email, a.email ? `mailto:${a.email}` : null],
    [`Relación con ${msg.firstName(ev.honoree_name) || 'quien celebra'}`, a.relationship],
    ['Grupo', a.group_name],
    ['¿Viene?', rsvp[a.rsvp]],
    ev.gift_enabled ? ['Regalo', `${gift[a.gift]}${a.gift === 'yes' && Number.isFinite(a.gift_amount) ? ` · ${msg.money(a.gift_amount)}` : ''}`] : null,
    ['Mensaje', a.guest_message],
    ['Datos', a.consent_at ? `Aceptó el uso de sus datos el ${madridTime(a.consent_at)}` : 'Aún no ha aceptado el uso de sus datos'],
  ].filter(r => r && r[1]);
  const baseUrl = mailer.getBaseUrl(req);
  const wa = msg.whatsappUrl(a.phone, `¡Hola ${a.first_name || ''}! `);
  mailer.sendOwnerEmail({
    event: ev, to: owner.email, replyTo: a.email, subject, heading, intro, rows,
    buttons: [{ label: 'Ver en Organizer', url: `${baseUrl}/organizer#/e/${ev.id}/invitados` }, wa && { label: 'WhatsApp', url: wa, color: '#1FAF55' }],
    footer: `${plural(s.yes, 'persona viene', 'personas vienen')} · ${plural(s.invited, 'persona', 'personas')} en la lista`,
  }).catch(e => console.error('[organizer] aviso al organizador fallido:', e.message));
}

// SQLite guarda en UTC («2026-12-03 08:12:40»); al organizador, en hora de Madrid.
function madridTime(ts) {
  const d = new Date(String(ts).replace(' ', 'T') + 'Z');
  return Number.isNaN(d.getTime()) ? String(ts)
    : d.toLocaleString('es-ES', { timeZone: msg.TZ, day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function plural(n, one, many) { return `${n} ${n === 1 ? one : many}`; }

function rsvpLabel(r) { return { yes: 'viene', no: 'no viene', maybe: 'aún no lo sabe', pending: 'sin responder' }[r] || r; }

function describeResponse(a, ev) {
  const parts = [`${a.name} ${rsvpLabel(a.rsvp)}`];
  if (!ev.gift_enabled) return parts.join('') + '.' + (a.guest_message ? `\n\nMensaje: «${a.guest_message}»` : '');
  if (a.gift === 'yes') parts.push(`participa en el regalo${Number.isFinite(a.gift_amount) ? ` con ${msg.money(a.gift_amount)}` : ''}`);
  if (a.gift === 'no') parts.push('no participa en el regalo');
  return parts.join(', ') + '.' + (a.guest_message ? `\n\nMensaje: «${a.guest_message}»` : '');
}

async function emailPersonalLink(ev, attendee, baseUrl) {
  if (!attendee.email || !mailer.smtpConfigured()) return false;
  const personal = `${baseUrl}/organizer/i/${attendee.token}`;
  const surprise = msg.surpriseText(ev);
  const text = `¡Hola ${attendee.first_name || msg.firstName(attendee.name)}!\n\n${surprise ? surprise + '\n\n' : ''}Este es tu enlace personal para ${ev.title}. Desde ahí puedes confirmar si vienes, cambiar tu respuesta${ev.gift_enabled ? ', participar en el regalo' : ''} y votar:\n\n${personal}\n\nGuárdalo: es sólo tuyo.`;
  try {
    await mailer.sendEventEmail({ event: ev, to: attendee.email, subject: `Tu invitación: ${ev.title}`, text, personalLink: personal, eventLink: `${baseUrl}/organizer/e/${ev.public_token}` });
    db.markContacted(ev.id, attendee.id, 'email', 'Enlace personal');
    return true;
  } catch (e) {
    console.error('[organizer] enlace personal no enviado:', e.message);
    db.markContacted(ev.id, attendee.id, 'email', 'Enlace personal', 'error', e.message);
    return false;
  }
}

function pageOr404(res, ok, file) {
  if (!ok) return res.status(404).sendFile(path.join(PUB, 'not-found.html'));
  res.sendFile(path.join(PUB, file));
}

// ════════════════════════════════ PÚBLICO ════════════════════════════════════
router.use('/assets', express.static(PUB, { index: false }));

router.get('/e/:token', withMapsCsp, (req, res) => pageOr404(res, db.getEventByPublicToken(req.params.token), 'guest.html'));
router.get('/i/:token', withMapsCsp, (req, res) => pageOr404(res, db.getAttendeeByToken(req.params.token), 'guest.html'));

router.get('/photo/:token', (req, res) => {
  const ev = db.getEventByPublicToken(req.params.token);
  const file = ev && media.photoPath(ev.honoree_photo);
  if (!file) return res.status(404).end();
  res.set('Cache-Control', 'private, max-age=300');
  res.sendFile(file);
});

router.get('/e/:token/calendario.ics', (req, res) => {
  const ev = db.getEventByPublicToken(req.params.token);
  const ics = ev && msg.buildIcs(ev, { url: `${mailer.getBaseUrl(req)}/organizer/e/${ev.public_token}` });
  if (!ics) return res.status(404).json({ error: 'Este evento aún no tiene fecha.' });
  res.set('Content-Type', 'text/calendar; charset=utf-8');
  res.set('Content-Disposition', 'attachment; filename="evento.ics"');
  res.send(ics);
});

router.get('/api/public/e/:token', (req, res) => {
  const ev = db.getEventByPublicToken(req.params.token);
  if (!ev) return res.status(404).json({ error: 'Evento no encontrado.' });
  res.json({
    mode: 'event',
    event: publicEvent(ev, mailer.getBaseUrl(req)),
    groups: db.listGroups(ev.id).map(g => g.name),
    doodle_open: db.listDoodles(ev.id).some(d => d.status === 'abierta'),
    ...guestSummary(ev),
  });
});

// Inscripción desde la página pública: apuntarse ES venir. Cada persona se apunta por
// sí misma (también quien acompaña a otra). Si el email ya está en la lista NO se toca
// nada: se le manda su enlace personal a ese email (quien escribe un email ajeno no
// puede cambiar la respuesta de otro).
router.post('/api/public/e/:token/signup', signupLimiter, json, async (req, res) => {
  try {
    const ev = db.getEventByPublicToken(req.params.token);
    if (!ev) return res.status(404).json({ error: 'Evento no encontrado.' });
    if (!ev.allow_signup) return res.status(403).json({ error: 'La inscripción libre está cerrada para este evento.' });
    const b = req.body || {};
    const missing = [['first_name', 'el nombre'], ['last_name', 'los apellidos'], ['relationship', 'tu relación con quien celebra']]
      .filter(([k]) => !String(b[k] || '').trim()).map(([, label]) => label);
    if (missing.length) return res.status(400).json({ error: `Falta ${missing.join(', ')}.` });
    // Con lista de grupos, elegir uno es obligatorio (lo de la lista o lo escrito en «Otro»).
    // Sin lista, el grupo lo pone el organizador y lo que llegue se ignora.
    const groups = db.signupGroups(ev);
    const group = groups.length ? String(b.group_name || '').trim() : null;
    if (groups.length && !group) return res.status(400).json({ error: 'Elige en qué grupo encajas mejor (o escribe el tuyo en «Otro»).' });
    if (!msg.isEmail(b.email)) return res.status(400).json({ error: 'Pon un email válido: ahí te llegará tu enlace.' });
    if (!msg.normalizePhone(b.phone)) return res.status(400).json({ error: 'Pon un móvil válido (con prefijo si no es de España).' });
    if (b.consent !== true) return res.status(400).json({ error: 'Para apuntarte tienes que aceptar el uso de tus datos para este evento.' });
    const baseUrl = mailer.getBaseUrl(req);

    const existing = db.findAttendeeByEmail(ev.id, b.email);
    if (existing) {
      const emailed = await emailPersonalLink(ev, existing, baseUrl);
      return res.json({ status: 'exists', emailed });
    }

    const a = db.addAttendee(ev.id, {
      first_name: b.first_name, last_name: b.last_name, email: b.email, phone: b.phone, relationship: b.relationship, rsvp: 'yes',
      group_name: group,
    }, 'signup');
    db.recordConsent(a.id);
    emailPersonalLink(ev, a, baseUrl);
    ownerNotice(req, ev, db.getAttendee(ev.id, a.id), {
      subject: `🎉 ${a.name} se ha apuntado`, heading: '¡Nueva inscripción!',
      intro: `${a.name} se acaba de apuntar a ${ev.title}. Estos son sus datos:`,
    });
    res.json({ status: 'created', token: a.token });
  } catch (e) { fail(res, e); }
});

function guestCtx(req, res) {
  const a = db.getAttendeeByToken(req.params.token);
  const ev = a && db.getEventById(a.event_id);
  if (!ev) { res.status(404).json({ error: 'Invitación no encontrada.' }); return null; }
  return { a, ev };
}

// Nada se guarda de alguien que no ha aceptado el uso de sus datos. Quien se apuntó
// solo ya aceptó; a quien metió el organizador se le pide la primera vez que responde.
function needsConsent(ctx, body, res) {
  if (ctx.a.consent_at) return false;
  if (body && body.consent === true) { db.recordConsent(ctx.a.id); ctx.a = db.getAttendee(ctx.ev.id, ctx.a.id); return false; }
  res.status(403).json({ error: 'Antes, acepta el uso de tus datos para este evento.', consent_required: true });
  return true;
}

// Lo que un invitado ve de cada Doodle: bloques, NÚMEROS y lo suyo. Nunca nombres.
function guestDoodles(a, ev) {
  const now = DC.madridNow();
  return db.listDoodles(ev.id).filter(d => d.status !== 'cerrada').map(d => {
    const st = db.doodleState(d);
    const keep = c => d.status !== 'abierta' || !DC.isPast(c.start, d.block_minutes, now);
    const mine = st.status.get(a.id) || {};
    return {
      id: d.id, title: d.title, message: d.message, block_minutes: d.block_minutes, status: d.status,
      options: st.options.filter(keep),
      counts: st.counts.filter(keep).map(c => ({ id: c.id, si: c.si, tal_vez: c.tal_vez, no: c.no, sin: c.sin, pueden: c.pueden })),
      mine: st.answers[a.id] || {}, responded: !!mine.responded_at, responded_at: mine.responded_at || null, comment: mine.comment || '',
      participants: st.people.length, responded_count: st.responded.length,
      decided: d.status === 'decidida' ? decidedInfo(d) : null,
    };
  });
}

function decidedInfo(d) {
  const day = DC.dayOf(d.decided_start);
  return {
    start: d.decided_start, end: d.decided_end, note: d.decision_note,
    date_text: msg.longDate(day), time_text: d.block_minutes === 1440 ? '' : `de ${DC.hm(d.decided_start)} a ${DC.hm(d.decided_end)}`,
  };
}

function guestPayload(req, a, ev) {
  return {
    mode: 'invite',
    event: publicEvent(ev, mailer.getBaseUrl(req)),
    me: {
      name: a.name, first_name: a.first_name, last_name: a.last_name, relationship: a.relationship, group_name: a.group_name,
      phone: a.phone, email: a.email,
      rsvp: a.rsvp, gift: a.gift, gift_amount: a.gift_amount,
      guest_message: a.guest_message, responded: !!a.responded_at, consented: !!a.consent_at,
    },
    polls: db.listPolls(ev.id, a.id),
    doodles: guestDoodles(a, ev),
    comments: db.listComments(ev.id).map(c => ({ id: c.id, name: c.name, group: c.group_name, text: c.text, created_at: c.created_at, mine: c.attendee_id === a.id })),
    ...guestSummary(ev),
  };
}

router.get('/api/public/i/:token', (req, res) => {
  const ctx = guestCtx(req, res);
  if (ctx) res.json(guestPayload(req, ctx.a, ctx.ev));
});

router.post('/api/public/i/:token/respond', guestLimiter, json, (req, res) => {
  try {
    const ctx = guestCtx(req, res);
    if (!ctx || needsConsent(ctx, req.body, res)) return;
    const before = ctx.a;
    // Sin regalo activado, lo que llegue sobre el regalo se ignora: ni se guarda ni avisa.
    const body = { ...(req.body || {}) };
    if (!ctx.ev.gift_enabled) { delete body.gift; delete body.gift_amount; }
    const after = db.respond(before, body);
    const changed = ['rsvp', 'guest_message', ...(ctx.ev.gift_enabled ? ['gift', 'gift_amount'] : [])].some(k => before[k] !== after[k]);
    if (changed) {
      ownerNotice(req, ctx.ev, after, {
        subject: `${after.name}: ${rsvpLabel(after.rsvp)}`, heading: 'Respuesta actualizada', intro: describeResponse(after, ctx.ev),
      });
    }
    res.json(guestPayload(req, after, ctx.ev));
  } catch (e) { fail(res, e); }
});

router.post('/api/public/i/:token/vote', guestLimiter, json, (req, res) => {
  try {
    const ctx = guestCtx(req, res);
    if (!ctx || needsConsent(ctx, req.body, res)) return;
    db.vote(ctx.a, Number((req.body || {}).poll_id), (req.body || {}).choices);
    res.json(guestPayload(req, ctx.a, ctx.ev));
  } catch (e) { fail(res, e); }
});

router.post('/api/public/i/:token/doodles/:did', guestLimiter, json, (req, res) => {
  try {
    const ctx = guestCtx(req, res);
    if (!ctx || needsConsent(ctx, req.body, res)) return;
    db.saveAvailability(ctx.a, Number(req.params.did), req.body || {});
    res.json(guestPayload(req, ctx.a, ctx.ev));
  } catch (e) { fail(res, e); }
});

router.post('/api/public/i/:token/comments', guestLimiter, json, (req, res) => {
  try {
    const ctx = guestCtx(req, res);
    if (!ctx || needsConsent(ctx, req.body, res)) return;
    db.addComment(ctx.a, (req.body || {}).text);
    res.json(guestPayload(req, ctx.a, ctx.ev));
  } catch (e) { fail(res, e); }
});

router.delete('/api/public/i/:token/comments/:id', guestLimiter, (req, res) => {
  const ctx = guestCtx(req, res);
  if (!ctx) return;
  db.deleteComment(ctx.ev.id, Number(req.params.id), ctx.a.id);
  res.json(guestPayload(req, ctx.a, ctx.ev));
});

// Derecho de supresión, sin pedírselo a nadie: borra a la persona con sus votos y
// opiniones. Al organizador le llega un aviso (sin los datos ya borrados).
router.delete('/api/public/i/:token', guestLimiter, (req, res) => {
  const ctx = guestCtx(req, res);
  if (!ctx) return;
  db.deleteAttendee(ctx.ev.id, ctx.a.id);
  notifyOwner(ctx.ev, `${ctx.a.name} ha borrado sus datos`, `${ctx.a.name} ha usado «Borrar mis datos» en ${ctx.ev.title}: ya no está en la lista.`);
  res.json({ deleted: true });
});

// ═══════════════════════════════ ORGANIZADOR ═════════════════════════════════
router.use(requireApp('organizer'));

router.get('/', withMapsCsp, (req, res) => res.sendFile(path.join(PUB, 'index.html')));

function ownEvent(req, res) {
  const ev = db.getEvent(Number(req.params.id), req.user.id);
  if (!ev) res.status(404).json({ error: 'Evento no encontrado.' });
  return ev;
}

function eventBundle(req, ev) {
  const baseUrl = mailer.getBaseUrl(req);
  return {
    event: { ...ev, signup_groups_list: db.signupGroups(ev), photo_url: ev.honoree_photo ? `/organizer/photo/${ev.public_token}` : null, public_url: `${baseUrl}/organizer/e/${ev.public_token}` },
    preview: publicEvent(ev, baseUrl),
    surprise_default: msg.surpriseText({ ...ev, is_surprise: 1, surprise_note: null }),
    date_note_default: msg.dateNoteDefault(ev),
    stats: db.stats(ev.id),
    groups: db.listGroups(ev.id),
    attendees: db.listAttendees(ev.id).map(a => ({
      ...a, personal_url: `${baseUrl}/organizer/i/${a.token}`, wa_number: msg.normalizePhone(a.phone),
    })),
    templates: db.listTemplates(ev.id),
    links: db.listLinks(ev.id),
    doodles: db.listDoodles(ev.id).map(d => {
      const st = db.doodleState(d);
      return {
        id: d.id, title: d.title, message: d.message, block_minutes: d.block_minutes, status: d.status,
        decided: d.status === 'decidida' ? decidedInfo(d) : null,
        starts: st.options.map(o => o.start), options: st.options.length, participants: st.people.length, responded: st.responded.length,
      };
    }),
    polls: db.listPolls(ev.id),
    comments: db.listComments(ev.id),
    messages: db.listMessages(ev.id, 60),
  };
}

router.get('/api/meta', (req, res) => {
  res.json({ types: db.EVENT_TYPES, variables: msg.VARIABLES, link_kinds: db.LINK_KINDS, smtp: mailer.smtpConfigured(), organizer: organizerName(req.user.id) });
});

router.get('/api/events', (req, res) => {
  res.json(db.listEvents(req.user.id).map(e => ({
    id: e.id, type: e.type, title: e.title, honoree_name: e.honoree_name, event_date: e.event_date,
    date_text: msg.longDate(e.event_date), place_name: e.place_name,
    photo_url: e.honoree_photo ? `/organizer/photo/${e.public_token}` : null,
    public_url: `${mailer.getBaseUrl(req)}/organizer/e/${e.public_token}`,
    invited: e.invited, yes: e.yes, people: e.people,
  })));
});

router.post('/api/events', json, (req, res) => {
  try {
    const ev = db.createEvent(req.user.id, req.body || {});
    res.status(201).json(eventBundle(req, ev));
  } catch (e) { fail(res, e); }
});

router.get('/api/events/:id', (req, res) => {
  const ev = ownEvent(req, res);
  if (ev) res.json(eventBundle(req, ev));
});

router.put('/api/events/:id', json, (req, res) => {
  try {
    if (!ownEvent(req, res)) return;
    res.json(eventBundle(req, db.updateEvent(Number(req.params.id), req.user.id, req.body || {})));
  } catch (e) { fail(res, e); }
});

router.delete('/api/events/:id', (req, res) => {
  const ev = db.deleteEvent(Number(req.params.id), req.user.id);
  if (!ev) return res.status(404).json({ error: 'Evento no encontrado.' });
  media.removePhoto(ev.honoree_photo);
  res.json({ ok: true });
});

router.post('/api/events/:id/photo', upload.single('photo'), async (req, res) => {
  try {
    const ev = ownEvent(req, res);
    if (!ev) return;
    if (!req.file || !req.file.buffer || !req.file.buffer.length) return res.status(400).json({ error: 'No llegó ninguna imagen.' });
    const name = await media.savePhoto(req.file.buffer);
    const prev = db.setEventPhoto(ev.id, req.user.id, name);
    if (prev) media.removePhoto(prev);
    res.json(eventBundle(req, db.getEvent(ev.id, req.user.id)));
  } catch (e) { fail(res, e); }
});

router.delete('/api/events/:id/photo', (req, res) => {
  const ev = ownEvent(req, res);
  if (!ev) return;
  const prev = db.setEventPhoto(ev.id, req.user.id, null);
  if (prev) media.removePhoto(prev);
  res.json(eventBundle(req, db.getEvent(ev.id, req.user.id)));
});

// ─── Asistentes ────────────────────────────────────────────────────────────────
router.post('/api/events/:id/attendees', json, (req, res) => {
  try {
    const ev = ownEvent(req, res);
    if (!ev) return;
    db.addAttendee(ev.id, req.body || {}, 'owner');
    res.status(201).json(eventBundle(req, ev));
  } catch (e) { fail(res, e); }
});

// Pegar una lista: una persona por línea, con lo que tenga separado por ; tab o ,
// Cada trozo se reconoce por su forma (email, teléfono); el primero que no es ni
// una cosa ni otra es el nombre y el siguiente, el grupo.
function parsePasted(text, defaultGroup) {
  const rows = [];
  String(text || '').split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return;
    const sep = line.includes('\t') ? '\t' : line.includes(';') ? ';' : ',';
    const cells = line.split(sep).map(s => s.trim()).filter(Boolean);
    if (!cells.length) return;
    const row = { line: i + 1, name: null, phone: null, email: null, group_name: null };
    for (const c of cells) {
      if (!row.email && msg.isEmail(c)) row.email = c;
      else if (!row.phone && /^[+\d][\d\s().-]{6,}$/.test(c)) row.phone = c;
      else if (!row.name) row.name = c;
      else if (!row.group_name) row.group_name = c;
    }
    if (!row.group_name && defaultGroup) row.group_name = defaultGroup;
    rows.push(row);
  });
  return rows;
}

router.post('/api/events/:id/attendees/bulk', json, (req, res) => {
  const ev = ownEvent(req, res);
  if (!ev) return;
  const rows = parsePasted((req.body || {}).text, String((req.body || {}).group_name || '').trim() || null);
  const skipped = [];
  let added = 0;
  for (const r of rows) {
    try {
      if (!r.name) throw new Error('sin nombre');
      db.addAttendee(ev.id, r, 'owner');
      added++;
    } catch (e) { skipped.push({ line: r.line, reason: e.message }); }
  }
  res.json({ added, skipped, bundle: eventBundle(req, ev) });
});

router.put('/api/events/:id/attendees/:aid', json, (req, res) => {
  try {
    const ev = ownEvent(req, res);
    if (!ev) return;
    if (!db.updateAttendee(ev.id, Number(req.params.aid), req.body || {})) return res.status(404).json({ error: 'Asistente no encontrado.' });
    res.json(eventBundle(req, ev));
  } catch (e) { fail(res, e); }
});

router.delete('/api/events/:id/attendees/:aid', (req, res) => {
  const ev = ownEvent(req, res);
  if (!ev) return;
  db.deleteAttendee(ev.id, Number(req.params.aid));
  res.json(eventBundle(req, ev));
});

router.post('/api/events/:id/links', json, (req, res) => {
  try {
    const ev = ownEvent(req, res);
    if (!ev) return;
    const b = req.body || {};
    db.addLink(ev.id, Number(b.attendee_id), Number(b.other_id), b.kind);
    res.status(201).json(eventBundle(req, ev));
  } catch (e) { fail(res, e); }
});

router.delete('/api/events/:id/links/:lid', (req, res) => {
  const ev = ownEvent(req, res);
  if (!ev) return;
  db.deleteLink(ev.id, Number(req.params.lid));
  res.json(eventBundle(req, ev));
});

// ─── Doodle (organizador) ──────────────────────────────────────────────────────
function ownDoodle(req, res, ev) {
  const d = db.getDoodle(ev.id, Number(req.params.did));
  if (!d) res.status(404).json({ error: 'Doodle no encontrado.' });
  return d;
}

// Resultados con nombres, sólo para el organizador.
function doodleDetail(req, ev, d) {
  const st = db.doodleState(d);
  const people = new Map(db.listAttendees(ev.id).map(a => [a.id, a]));
  const baseUrl = mailer.getBaseUrl(req);
  const tpl = db.ensureTemplate(ev.id, msg.DOODLE_TEMPLATE);
  const opts = { baseUrl, organizer: organizerName(req.user.id) };
  const valueOf = (pid, oid) => (st.responded.includes(pid) ? ((st.answers[pid] || {})[oid] || 'no') : 'sin');
  return {
    doodle: { ...d, decided: d.status === 'decidida' ? decidedInfo(d) : null },
    options: st.options,
    ranked: st.ranked.map(c => {
      const who = { si: [], tal_vez: [], no: [], sin: [] };
      for (const pid of st.people) who[valueOf(pid, c.id)].push(people.get(pid).name);
      return { ...c, best: st.best.includes(c.id), chosen: d.decided_start === c.start, who };
    }),
    people: st.people.map(pid => {
      const a = people.get(pid), s0 = st.status.get(pid) || {};
      const vars = msg.templateVars(ev, a, opts);
      const text = `⏰ Todavía no tenemos tu disponibilidad.\n\n${msg.render(tpl.body, vars)}`;
      return {
        id: pid, name: a.name, has_email: msg.isEmail(a.email), personal_url: `${baseUrl}/organizer/i/${a.token}`,
        responded_at: s0.responded_at || null, comment: s0.comment || null,
        reminders: s0.reminders || 0, last_reminder_at: s0.last_reminder_at || null,
        wa_reminder_url: msg.whatsappUrl(a.phone, text),
        values: Object.fromEntries(st.options.map(o => [o.id, valueOf(pid, o.id)])),
      };
    }),
  };
}

router.post('/api/events/:id/doodles', json, (req, res) => {
  try {
    const ev = ownEvent(req, res);
    if (!ev) return;
    const d = db.createDoodle(ev.id, req.body || {});
    db.ensureTemplate(ev.id, msg.DOODLE_TEMPLATE);
    res.status(201).json({ doodle_id: d.id, bundle: eventBundle(req, ev) });
  } catch (e) { fail(res, e); }
});

router.get('/api/events/:id/doodles/:did', (req, res) => {
  const ev = ownEvent(req, res);
  if (!ev) return;
  const d = ownDoodle(req, res, ev);
  if (d) res.json(doodleDetail(req, ev, d));
});

router.put('/api/events/:id/doodles/:did', json, (req, res) => {
  try {
    const ev = ownEvent(req, res);
    if (!ev) return;
    const d = ownDoodle(req, res, ev);
    if (!d) return;
    const b = req.body || {};
    if (b.status) db.setDoodleStatus(ev.id, d.id, b.status);
    else {
      if (d.status !== 'abierta') return res.status(409).json({ error: 'Sólo se cambian los bloques con el Doodle abierto.' });
      db.updateDoodle(ev.id, d.id, b);
    }
    res.json({ detail: doodleDetail(req, ev, db.getDoodle(ev.id, d.id)), bundle: eventBundle(req, ev) });
  } catch (e) { fail(res, e); }
});

router.delete('/api/events/:id/doodles/:did', (req, res) => {
  const ev = ownEvent(req, res);
  if (!ev) return;
  db.deleteDoodle(ev.id, Number(req.params.did));
  res.json(eventBundle(req, ev));
});

// Recordatorios por email a quien falta: nunca a quien ya respondió y, a cada persona,
// como mucho uno por hora.
router.post('/api/events/:id/doodles/:did/remind', json, async (req, res) => {
  try {
    const ev = ownEvent(req, res);
    if (!ev) return;
    const d = ownDoodle(req, res, ev);
    if (!d) return;
    if (!mailer.smtpConfigured()) return res.status(503).json({ error: 'El envío de emails no está configurado en el servidor (SMTP).' });
    const st = db.doodleState(d);
    const ids = new Set((Array.isArray((req.body || {}).attendee_ids) ? req.body.attendee_ids : st.people).map(Number));
    const tpl = db.ensureTemplate(ev.id, msg.DOODLE_TEMPLATE);
    const baseUrl = mailer.getBaseUrl(req);
    const owner = authStore.getUserById(req.user.id);
    const opts = { baseUrl, organizer: organizerName(req.user.id) };
    const results = [];
    for (const a of db.listAttendees(ev.id).filter(x => ids.has(x.id))) {
      const s0 = st.status.get(a.id) || {};
      const skip = st.responded.includes(a.id) ? 'ya ha respondido'
        : !msg.isEmail(a.email) ? 'sin email'
          : s0.last_reminder_at && Date.now() - new Date(String(s0.last_reminder_at).replace(' ', 'T') + 'Z').getTime() < 3600000 ? 'se le ha escrito hace menos de una hora' : null;
      if (skip) { results.push({ id: a.id, name: a.name, ok: false, skipped: skip }); continue; }
      const vars = msg.templateVars(ev, a, opts);
      try {
        await mailer.sendEventEmail({
          event: ev, to: a.email, subject: `Recordatorio: ${msg.render(tpl.subject, vars)}`,
          text: `⏰ Todavía no tenemos tu disponibilidad.\n\n${msg.render(tpl.body, vars)}`,
          personalLink: vars.enlace, attachIcs: false, replyTo: owner && owner.email, fromName: opts.organizer || undefined,
        });
        db.markDoodleReminder(d.id, a.id);
        db.markContacted(ev.id, a.id, 'email', 'Recordatorio del Doodle');
        results.push({ id: a.id, name: a.name, ok: true });
      } catch (e) {
        db.markContacted(ev.id, a.id, 'email', 'Recordatorio del Doodle', 'error', e.message);
        results.push({ id: a.id, name: a.name, ok: false, error: e.message });
      }
    }
    res.json({ sent: results.filter(r => r.ok).length, results, detail: doodleDetail(req, ev, d) });
  } catch (e) { fail(res, e); }
});

// Un recordatorio por WhatsApp lo abre el organizador: aquí sólo se cuenta.
router.post('/api/events/:id/doodles/:did/remind-mark', json, (req, res) => {
  const ev = ownEvent(req, res);
  if (!ev) return;
  const d = ownDoodle(req, res, ev);
  if (!d) return;
  const a = db.getAttendee(ev.id, Number((req.body || {}).attendee_id));
  if (!a) return res.status(404).json({ error: 'Asistente no encontrado.' });
  db.markDoodleReminder(d.id, a.id);
  db.markContacted(ev.id, a.id, 'whatsapp', 'Recordatorio del Doodle', 'opened');
  res.json(doodleDetail(req, ev, d));
});

const DECISION_SUBJECT = '🎉 {evento}: ¡ya tenemos fecha!';
const DECISION_BODY = `¡Hola {nombre}!

{sorpresa}

Ya tenemos fecha para {evento}:

📅 {fecha}
🕗 {hora}
📍 {lugar}

{nota}

Añádelo a tu calendario: {calendario}

Tu enlace, con toda la información: {enlace}

¡Nos vemos!
{organizador}`;

// LO QUE SE DECIDE, sin escribir nada: de aquí salen la vista previa y el envío, así
// que no pueden decir cosas distintas.
function whatIsDecided(ev, d, body) {
  const options = db.doodleOptions(d.id);
  const first = options.find(o => o.id === Number(body.option_id));
  if (!first) throw db.httpError(400, 'Elige uno de los bloques del Doodle.');
  let last = first;
  if (body.until_option_id && Number(body.until_option_id) !== first.id) {
    last = DC.consecutive(options, first.id).find(o => o.id === Number(body.until_option_id));
    if (!last) throw db.httpError(400, 'El final tiene que ser un bloque seguido del primero, el mismo día.');
  }
  const day = DC.dayOf(first.start);
  const toTime = s => (DC.dayOf(s) !== day ? '00:00' : s.slice(11, 16));
  const timed = d.block_minutes !== 1440;
  const patch = timed ? { event_date: day, start_time: first.start.slice(11, 16), end_time: toTime(last.end) } : { event_date: day };
  const decidedEvent = { ...ev, ...patch };
  return {
    start: first.start, end: last.end, note: String(body.note || '').trim() || null,
    setEventDate: body.set_event_date !== false, patch, decidedEvent,
    render(attendee, opts) {
      const vars = msg.templateVars(decidedEvent, attendee, opts);
      vars.nota = String(body.note || '').trim();
      return { subject: msg.render(DECISION_SUBJECT, vars), text: msg.render(DECISION_BODY, vars), vars };
    },
  };
}

router.post('/api/events/:id/doodles/:did/decide', json, async (req, res) => {
  try {
    const ev = ownEvent(req, res);
    if (!ev) return;
    const d = ownDoodle(req, res, ev);
    if (!d) return;
    const b = req.body || {};
    const dec = whatIsDecided(ev, d, b);
    const opts = { baseUrl: mailer.getBaseUrl(req), organizer: organizerName(req.user.id) };
    const st = db.doodleState(d);
    const recipients = db.listAttendees(ev.id).filter(a => st.people.includes(a.id) && msg.isEmail(a.email));

    if (b.preview) {
      const sample = recipients[0] || { name: 'María', first_name: 'María', token: 'enlace-de-ejemplo' };
      return res.json({ ...dec.render(sample, opts), vars: undefined, recipients: recipients.length, sample: sample.name });
    }

    db.decideDoodle(ev.id, d.id, { start: dec.start, end: dec.end, note: dec.note });
    let current = ev;
    if (dec.setEventDate) current = db.updateEvent(ev.id, req.user.id, dec.patch);
    const results = [];
    if (b.send) {
      if (!mailer.smtpConfigured()) return res.status(503).json({ error: 'Decisión guardada, pero el envío de emails no está configurado (SMTP).' });
      const owner = authStore.getUserById(req.user.id);
      for (const a of recipients) {
        const m = dec.render(a, opts);
        try {
          await mailer.sendEventEmail({
            event: { ...current, ...dec.patch }, to: a.email, subject: m.subject, text: m.text,
            personalLink: m.vars.enlace, eventLink: m.vars.enlace_evento, attachIcs: true,
            replyTo: owner && owner.email, fromName: opts.organizer || undefined,
          });
          db.markContacted(ev.id, a.id, 'email', 'Decisión del Doodle');
          results.push({ id: a.id, name: a.name, ok: true });
        } catch (e) {
          db.markContacted(ev.id, a.id, 'email', 'Decisión del Doodle', 'error', e.message);
          results.push({ id: a.id, name: a.name, ok: false, error: e.message });
        }
      }
    }
    res.json({ sent: results.filter(r => r.ok).length, failed: results.filter(r => !r.ok).length, results,
      detail: doodleDetail(req, current, db.getDoodle(ev.id, d.id)), bundle: eventBundle(req, current) });
  } catch (e) { fail(res, e); }
});

router.get('/api/events/:id/export.csv', (req, res) => {
  const ev = ownEvent(req, res);
  if (!ev) return;
  const cell = v => {
    let s = String(v == null ? '' : v);
    if (/^[=+\-@]/.test(s)) s = "'" + s;                     // que Excel no lo tome por fórmula
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rsvp = { yes: 'Sí', no: 'No', maybe: 'Quizá', pending: 'Sin respuesta' };
  const gift = { yes: 'Sí', no: 'No', pending: 'Sin respuesta' };
  const kinds = Object.fromEntries(db.LINK_KINDS.map(k => [k.id, k.label]));
  const links = new Map();
  for (const l of db.listLinks(ev.id)) {
    if (!links.has(l.attendee_id)) links.set(l.attendee_id, []);
    links.get(l.attendee_id).push(`${kinds[l.kind]} ${l.other_name}`);
  }
  const lines = [['Nombre', 'Apellidos', 'Relación', 'Grupo', 'Móvil', 'Email', 'Asiste', 'Regalo', 'Aportación', 'Vínculos', 'Aceptó datos', 'Mensaje', 'Notas'].join(';')];
  for (const a of db.listAttendees(ev.id)) {
    lines.push([a.first_name, a.last_name, a.relationship, a.group_name, a.phone, a.email, rsvp[a.rsvp], gift[a.gift],
      Number.isFinite(a.gift_amount) ? String(a.gift_amount).replace('.', ',') : '', (links.get(a.id) || []).join(', '),
      a.consent_at ? `${a.consent_at} UTC (${a.consent_version})` : '', a.guest_message, a.notes].map(cell).join(';'));
  }
  const file = `${ev.title.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'evento'}.csv`;
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(file)}`);
  res.send('﻿' + lines.join('\r\n'));
});

// ─── Plantillas y mensajes ─────────────────────────────────────────────────────
router.post('/api/events/:id/templates', json, (req, res) => {
  try {
    const ev = ownEvent(req, res);
    if (!ev) return;
    db.saveTemplate(ev.id, { ...(req.body || {}), id: undefined });
    res.status(201).json(eventBundle(req, ev));
  } catch (e) { fail(res, e); }
});

router.put('/api/events/:id/templates/:tid', json, (req, res) => {
  try {
    const ev = ownEvent(req, res);
    if (!ev) return;
    db.saveTemplate(ev.id, { ...(req.body || {}), id: Number(req.params.tid) });
    res.json(eventBundle(req, ev));
  } catch (e) { fail(res, e); }
});

router.delete('/api/events/:id/templates/:tid', (req, res) => {
  const ev = ownEvent(req, res);
  if (!ev) return;
  db.deleteTemplate(ev.id, Number(req.params.tid));
  res.json(eventBundle(req, ev));
});

function templateSource(ev, body) {
  if (body.template_id) {
    const t = db.getTemplate(ev.id, Number(body.template_id));
    if (!t) throw db.httpError(404, 'Plantilla no encontrada.');
    return { name: t.name, subject: body.subject != null ? body.subject : t.subject, body: body.body != null ? body.body : t.body };
  }
  return { name: 'Mensaje', subject: body.subject || '', body: body.body || '' };
}

// Cada mensaje ya personalizado, con sus enlaces de WhatsApp y de correo. La interfaz
// los pone en enlaces <a> de verdad: abrir WhatsApp tras un fetch lo bloquea Safari.
router.post('/api/events/:id/render', json, (req, res) => {
  try {
    const ev = ownEvent(req, res);
    if (!ev) return;
    const src = templateSource(ev, req.body || {});
    const opts = { baseUrl: mailer.getBaseUrl(req), organizer: organizerName(req.user.id) };
    const one = a => {
      const vars = msg.templateVars(ev, a, opts);
      const subject = msg.render(src.subject, vars);
      const body = msg.render(src.body, vars);
      return { subject, body, whatsapp_url: a ? msg.whatsappUrl(a.phone, body) : null, mailto_url: a ? msg.mailtoUrl(a.email, subject, body) : null };
    };
    const ids = Array.isArray(req.body.attendee_ids) ? new Set(req.body.attendee_ids.map(Number)) : null;
    const attendees = db.listAttendees(ev.id).filter(a => !ids || ids.has(a.id));
    const group = one(null);
    res.json({
      name: src.name,
      group: { ...group, whatsapp_url: msg.whatsappShareUrl(group.body) },
      attendees: attendees.map(a => ({ attendee_id: a.id, ...one(a) })),
    });
  } catch (e) { fail(res, e); }
});

router.post('/api/events/:id/log', json, (req, res) => {
  const ev = ownEvent(req, res);
  if (!ev) return;
  const b = req.body || {};
  const a = b.attendee_id ? db.getAttendee(ev.id, Number(b.attendee_id)) : null;
  db.markContacted(ev.id, a ? a.id : null, b.channel === 'email' ? 'email' : 'whatsapp', String(b.template_name || '').slice(0, 80), 'opened');
  res.json({ ok: true });
});

router.post('/api/events/:id/send-email', json, async (req, res) => {
  try {
    const ev = ownEvent(req, res);
    if (!ev) return;
    if (!mailer.smtpConfigured()) return res.status(503).json({ error: 'El envío de emails no está configurado en el servidor (SMTP).' });
    const b = req.body || {};
    const src = templateSource(ev, b);
    if (!src.subject.trim() || !src.body.trim()) return res.status(400).json({ error: 'Falta el asunto o el texto.' });
    const ids = new Set((Array.isArray(b.attendee_ids) ? b.attendee_ids : []).map(Number));
    const targets = db.listAttendees(ev.id).filter(a => ids.has(a.id));
    if (!targets.length) return res.status(400).json({ error: 'No hay destinatarios.' });

    const baseUrl = mailer.getBaseUrl(req);
    const owner = authStore.getUserById(req.user.id);
    const opts = { baseUrl, organizer: organizerName(req.user.id) };
    const results = [];
    for (const a of targets) {
      if (!msg.isEmail(a.email)) { results.push({ attendee_id: a.id, name: a.name, ok: false, error: 'Sin email' }); continue; }
      const vars = msg.templateVars(ev, a, opts);
      try {
        await mailer.sendEventEmail({
          event: ev, to: a.email,
          subject: msg.render(src.subject, vars), text: msg.render(src.body, vars),
          personalLink: vars.enlace, eventLink: vars.enlace_evento,
          attachIcs: b.attach_ics !== false,
          replyTo: owner && owner.email, fromName: opts.organizer || undefined,
        });
        db.markContacted(ev.id, a.id, 'email', src.name);
        results.push({ attendee_id: a.id, name: a.name, ok: true });
      } catch (e) {
        db.markContacted(ev.id, a.id, 'email', src.name, 'error', e.message);
        results.push({ attendee_id: a.id, name: a.name, ok: false, error: e.message });
      }
    }
    res.json({ sent: results.filter(r => r.ok).length, failed: results.filter(r => !r.ok).length, results, bundle: eventBundle(req, ev) });
  } catch (e) { fail(res, e); }
});

// ─── Votaciones y opiniones ────────────────────────────────────────────────────
router.post('/api/events/:id/polls', json, (req, res) => {
  try {
    const ev = ownEvent(req, res);
    if (!ev) return;
    db.createPoll(ev.id, req.body || {});
    res.status(201).json(eventBundle(req, ev));
  } catch (e) { fail(res, e); }
});

router.put('/api/events/:id/polls/:pid', json, (req, res) => {
  const ev = ownEvent(req, res);
  if (!ev) return;
  db.setPollClosed(ev.id, Number(req.params.pid), !!(req.body || {}).closed);
  res.json(eventBundle(req, ev));
});

router.delete('/api/events/:id/polls/:pid', (req, res) => {
  const ev = ownEvent(req, res);
  if (!ev) return;
  db.deletePoll(ev.id, Number(req.params.pid));
  res.json(eventBundle(req, ev));
});

router.delete('/api/events/:id/comments/:cid', (req, res) => {
  const ev = ownEvent(req, res);
  if (!ev) return;
  db.deleteComment(ev.id, Number(req.params.cid));
  res.json(eventBundle(req, ev));
});

module.exports = router;
module.exports.parsePasted = parsePasted;
