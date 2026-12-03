const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { useTempDb, makeUser } = require('./helpers');

useTempDb();
process.env.SMTP_USER = 'hub@test.local';
process.env.SMTP_PASS = 'x';
process.env.BASE_URL = 'https://hub.test';
const store = require('../apps/auth/store');
const odb = require('../apps/organizer/db');
const mailer = require('../apps/organizer/mailer');
const D = require('../apps/organizer/public/doodle-core');
const app = require('../server');

const sent = [];
mailer.setTransport({ sendMail: async (m) => { sent.push(m); return { messageId: 'x' }; } });

// Fechas desde el reloj (nunca escritas a mano): el test pasa igual con el reloj adelantado.
const DAY = D.addDays(D.madridNow().slice(0, 10), 10);
const NEXT = D.addDays(DAY, 1);
const at = (day, hh) => `${day}T${hh}:00`;

let base, server, A;
before(async () => {
  await new Promise(r => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}`;
  A = makeUser(store, 'doodle.org@test.com');
  A.cookie = `jt_sid=${store.createSession(A.id).sid}`;
});
after(() => { try { server.close(); } catch { /* ignore */ } });

function call(method, p, { user, body } = {}) {
  const h = {};
  if (user) h.Cookie = user.cookie;
  if (body !== undefined) h['Content-Type'] = 'application/json';
  return fetch(base + p, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
}
const j = async r => ({ status: r.status, body: await r.json() });

async function setup() {
  const ev = (await j(await call('POST', '/organizer/api/events', { user: A, body: { type: 'cumpleanos', honoree_name: 'Ana García', is_surprise: true } }))).body.event;
  for (const [name, email] of [['Luis Pérez', 'luis@x.com'], ['Marta Ruiz', 'marta@x.com'], ['Koldo Sin Email', null]]) {
    await call('POST', `/organizer/api/events/${ev.id}/attendees`, { user: A, body: { name, email, phone: '600112233' } });
  }
  const people = (await j(await call('GET', `/organizer/api/events/${ev.id}`, { user: A }))).body.attendees;
  const tok = n => people.find(p => p.name === n).token;
  const r = await j(await call('POST', `/organizer/api/events/${ev.id}/doodles`, { user: A, body: {
    title: '¿Qué día hacemos la fiesta?', block_minutes: 60, starts: [at(DAY, '19'), at(DAY, '18'), at(DAY, '20'), at(NEXT, '18')],
  } }));
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return { ev, people, tok, did: r.body.doodle_id, bundle: r.body.bundle };
}
const save = (t, did, answers, extra = {}) => call('POST', `/organizer/api/public/i/${t}/doodles/${did}`, { body: { answers, consent: true, ...extra } });

test('crear: bloques válidos, alineados, futuros, sin repetir y como mucho 200; crea su plantilla', async () => {
  const ev = (await j(await call('POST', '/organizer/api/events', { user: A, body: { type: 'cumpleanos', honoree_name: 'X' } }))).body.event;
  const url = `/organizer/api/events/${ev.id}/doodles`;
  const bad = async body => (await j(await call('POST', url, { user: A, body: { title: 'T', block_minutes: 60, ...body } }))).status;
  assert.equal(await bad({ starts: [] }), 400);
  assert.equal(await bad({ starts: [`${DAY}T18:30`] }), 400, 'media hora en bloques de una hora');
  assert.equal(await bad({ starts: [`${D.addDays(D.madridNow().slice(0, 10), -1)}T18:00`] }), 400, 'pasado');
  assert.equal(await bad({ block_minutes: 45, starts: [at(DAY, '18')] }), 400);
  assert.equal(await bad({ title: '', starts: [at(DAY, '18')] }), 400);
  const many = Array.from({ length: 201 }, (_, i) => D.addMinutes(`${DAY}T00:00`, i * 30));
  assert.equal(await bad({ block_minutes: 30, starts: many }), 400);

  const ok = await j(await call('POST', url, { user: A, body: { title: 'Fecha', block_minutes: 1440, starts: [`${DAY}T00:00`, `${DAY}T00:00`] } }));
  assert.equal(ok.status, 201);
  assert.equal(ok.body.bundle.doodles[0].options, 1, 'sin repetidos');
  assert.ok(ok.body.bundle.templates.some(t => t.kind === 'doodle'));
});

test('responder: cada uno desde su enlace; la página sólo enseña números, nunca nombres', async () => {
  const { tok, did } = await setup();
  const luis = (await j(await call('GET', `/organizer/api/public/i/${tok('Luis Pérez')}`))).body;
  const opts = luis.doodles[0].options;
  const id = h => opts.find(o => o.start === at(DAY, h)).id;
  assert.equal(luis.doodles[0].participants, 3);

  const noConsent = await call('POST', `/organizer/api/public/i/${tok('Luis Pérez')}/doodles/${did}`, { body: { answers: { [id('19')]: 'si' } } });
  assert.equal(noConsent.status, 403, 'sin aceptar el uso de datos no se guarda');

  await save(tok('Luis Pérez'), did, { [id('19')]: 'si', [id('20')]: 'tal_vez', 999999: 'si', [id('18')]: 'quizás' });
  const r = await j(await save(tok('Marta Ruiz'), did, { [id('19')]: 'si', [id('18')]: 'si' }, { comment: 'Mejor tarde' }));
  const dd = r.body.doodles[0];
  assert.equal(dd.responded, true);
  assert.equal(dd.responded_count, 2);
  const c = Object.fromEntries(dd.counts.map(x => [x.id, [x.si, x.tal_vez, x.no, x.sin]]));
  assert.deepEqual(c[id('19')], [2, 0, 0, 1]);
  assert.deepEqual(c[id('18')], [1, 0, 1, 1], 'Luis respondió y no marcó las 18 (lo que mandó no era válido): no puede');
  assert.deepEqual(c[id('20')], [0, 1, 1, 1]);

  assert.equal(dd.comment, 'Mejor tarde', 'Marta ve su propio comentario');
  const luisVe = JSON.stringify((await j(await call('GET', `/organizer/api/public/i/${tok('Luis Pérez')}`))).body.doodles);
  for (const secret of ['Marta', 'Koldo', 'Mejor tarde', 'marta@x.com']) assert.ok(!luisVe.includes(secret), `Luis ve ${secret}`);
});

test('el organizador ve el orden, quién puede y quién no, y la tabla', async () => {
  const { ev, tok, did } = await setup();
  const opts = (await j(await call('GET', `/organizer/api/public/i/${tok('Luis Pérez')}`))).body.doodles[0].options;
  const id = (day, h) => opts.find(o => o.start === at(day, h)).id;
  await save(tok('Luis Pérez'), did, { [id(DAY, '19')]: 'si', [id(NEXT, '18')]: 'tal_vez' });
  await save(tok('Marta Ruiz'), did, { [id(DAY, '19')]: 'si', [id(NEXT, '18')]: 'si' });
  const det = (await j(await call('GET', `/organizer/api/events/${ev.id}/doodles/${did}`, { user: A }))).body;
  assert.equal(det.ranked[0].start, at(DAY, '19'));
  assert.equal(det.ranked[0].best, true);
  assert.deepEqual(det.ranked[0].who, { si: ['Luis Pérez', 'Marta Ruiz'], tal_vez: [], no: [], sin: ['Koldo Sin Email'] });
  assert.equal(det.ranked[1].start, at(NEXT, '18'), 'mismos «pueden»; menos «puedo» seguros');
  const marta = det.people.find(p => p.name === 'Marta Ruiz');
  assert.equal(marta.values[id(DAY, '18')], 'no');
  assert.equal(det.people.find(p => p.name === 'Koldo Sin Email').values[id(DAY, '18')], 'sin');
  assert.match(det.people[0].wa_reminder_url, /^https:\/\/wa\.me\/34600112233\?text=/);
});

test('editar bloques: los que siguen conservan las respuestas; cambiar el tamaño empieza de cero', async () => {
  const { ev, tok, did } = await setup();
  const opts = (await j(await call('GET', `/organizer/api/public/i/${tok('Luis Pérez')}`))).body.doodles[0].options;
  const id = h => opts.find(o => o.start === at(DAY, h)).id;
  await save(tok('Luis Pérez'), did, { [id('19')]: 'si', [id('20')]: 'si' });
  const r = await j(await call('PUT', `/organizer/api/events/${ev.id}/doodles/${did}`, { user: A, body: { starts: [at(DAY, '19'), at(DAY, '21')] } }));
  const luis = r.body.detail.people.find(p => p.name === 'Luis Pérez');
  assert.deepEqual(r.body.detail.options.map(o => o.start), [at(DAY, '19'), at(DAY, '21')]);
  assert.equal(luis.values[id('19')], 'si', 'el de las 19 sigue con su respuesta');
  const nuevo = r.body.detail.options.find(o => o.start === at(DAY, '21')).id;
  assert.equal(luis.values[nuevo], 'no', 'el nuevo: respondió antes de que existiera');

  const r2 = await j(await call('PUT', `/organizer/api/events/${ev.id}/doodles/${did}`, { user: A, body: { block_minutes: 1440, starts: [`${DAY}T00:00`] } }));
  assert.equal(r2.body.detail.options.length, 1);
  assert.equal(r2.body.detail.ranked[0].si, 0);
});

test('recordar: sólo a quien falta, con email, y no dos veces en una hora', async () => {
  const { ev, tok, did } = await setup();
  await save(tok('Luis Pérez'), did, {});
  sent.length = 0;
  const r = await j(await call('POST', `/organizer/api/events/${ev.id}/doodles/${did}/remind`, { user: A, body: {} }));
  const by = Object.fromEntries(r.body.results.map(x => [x.name, x.ok ? 'ok' : (x.skipped || x.error)]));
  assert.deepEqual(by, { 'Luis Pérez': 'ya ha respondido', 'Marta Ruiz': 'ok', 'Koldo Sin Email': 'sin email' });
  assert.equal(sent.length, 1);
  assert.match(sent[0].subject, /^Recordatorio: /);
  assert.match(sent[0].text, /Todavía no tenemos tu disponibilidad/);
  assert.match(sent[0].text, /Ana no sabe nada/, 'lleva el aviso de sorpresa de la plantilla');
  assert.equal(r.body.detail.people.find(p => p.name === 'Marta Ruiz').reminders, 1);
  const again = await j(await call('POST', `/organizer/api/events/${ev.id}/doodles/${did}/remind`, { user: A, body: {} }));
  assert.equal(again.body.results.find(x => x.name === 'Marta Ruiz').skipped, 'se le ha escrito hace menos de una hora');

  const koldo = (await j(await call('POST', `/organizer/api/events/${ev.id}/doodles/${did}/remind-mark`, { user: A,
    body: { attendee_id: r.body.detail.people.find(p => p.name === 'Koldo Sin Email').id } }))).body;
  assert.equal(koldo.people.find(p => p.name === 'Koldo Sin Email').reminders, 1, 'el de WhatsApp también cuenta');
});

test('decidir: la vista previa no escribe nada; decidir pone la fecha del evento y avisa con la cita', async () => {
  const { ev, tok, did } = await setup();
  const opts = (await j(await call('GET', `/organizer/api/public/i/${tok('Luis Pérez')}`))).body.doodles[0].options;
  const id = (day, h) => opts.find(o => o.start === at(day, h)).id;
  const url = `/organizer/api/events/${ev.id}/doodles/${did}/decide`;

  assert.equal((await call('POST', url, { user: A, body: { option_id: id(DAY, '18'), until_option_id: id(NEXT, '18'), preview: true } })).status, 400,
    'el final tiene que ser seguido y del mismo día');
  const pv = (await j(await call('POST', url, { user: A, body: { option_id: id(DAY, '18'), until_option_id: id(DAY, '20'), note: 'Cena y copas', preview: true } }))).body;
  assert.equal(pv.recipients, 2);
  assert.match(pv.subject, /ya tenemos fecha/);
  assert.match(pv.text, new RegExp(`${msgLong(DAY)}[\\s\\S]*de 18:00 a 21:00[\\s\\S]*Cena y copas`));
  assert.equal(odb.getDoodle(ev.id, did).status, 'abierta', 'mirar no decide');
  assert.equal(odb.getEventById(ev.id).event_date, null);

  sent.length = 0;
  const r = (await j(await call('POST', url, { user: A, body: { option_id: id(DAY, '18'), until_option_id: id(DAY, '20'), note: 'Cena y copas', send: true } }))).body;
  assert.equal(r.sent, 2);
  const e = odb.getEventById(ev.id);
  assert.deepEqual([e.event_date, e.start_time, e.end_time], [DAY, '18:00', '21:00']);
  assert.equal(sent[0].text, pv.text.replace(/María|Luis/, sent[0].text.match(/¡Hola (\w+)!/)[1]), 'sale lo mismo que se leyó');
  const ics = sent[0].attachments.find(a => a.filename === 'evento.ics').content;
  assert.match(ics, new RegExp(`DTSTART;TZID=Europe/Madrid:${DAY.replace(/-/g, '')}T180000`));

  const luis = (await j(await call('GET', `/organizer/api/public/i/${tok('Luis Pérez')}`))).body;
  assert.equal(luis.doodles[0].decided.time_text, 'de 18:00 a 21:00');
  assert.equal(luis.event.time_text, 'de 18:00 a 21:00', 'la página del evento ya no dice «por confirmar»');
  assert.equal((await save(tok('Luis Pérez'), did, {})).status, 409, 'decidido, ya no se responde');
});

test('cerrado no se ve; y un invitado no responde un Doodle de otro evento', async () => {
  const a = await setup();
  const b = await setup();
  assert.equal((await save(a.tok('Luis Pérez'), b.did, {})).status, 404);
  await call('PUT', `/organizer/api/events/${a.ev.id}/doodles/${a.did}`, { user: A, body: { status: 'cerrada' } });
  assert.equal((await j(await call('GET', `/organizer/api/public/i/${a.tok('Luis Pérez')}`))).body.doodles.length, 0);
  assert.equal((await save(a.tok('Luis Pérez'), a.did, {})).status, 409);
});

function msgLong(day) { return require('../apps/organizer/messages').longDate(day); }
