const { test, before, after } = require('node:test');
const assert = require('node:assert');
const sharp = require('sharp');
const { useTempDb, makeUser } = require('./helpers');

useTempDb();
process.env.SMTP_USER = 'hub@test.local';
process.env.SMTP_PASS = 'x';
process.env.BASE_URL = 'https://hub.test';
const store = require('../apps/auth/store');
const odb = require('../apps/organizer/db');
const mailer = require('../apps/organizer/mailer');
const app = require('../server');

const sent = [];
mailer.setTransport({ sendMail: async (m) => { sent.push(m); return { messageId: 'x' }; } });

let base, server, A, B;
before(async () => {
  await new Promise(r => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}`;
  A = makeUser(store, 'ana.org@test.com');
  B = makeUser(store, 'otro.org@test.com');
  A.cookie = `jt_sid=${store.createSession(A.id).sid}`;
  B.cookie = `jt_sid=${store.createSession(B.id).sid}`;
});
after(() => { try { server.close(); } catch { /* ignore */ } });

function call(method, p, { user, body, headers = {} } = {}) {
  const h = { ...headers };
  if (user) h.Cookie = user.cookie;
  if (body !== undefined) h['Content-Type'] = 'application/json';
  return fetch(base + p, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' });
}
const jsonOf = async (r) => ({ status: r.status, body: await r.json() });

async function newEvent(extra = {}) {
  const r = await jsonOf(await call('POST', '/organizer/api/events', { user: A, body: {
    type: 'cumpleanos', honoree_name: 'Ana García', honoree_age: 40,
    event_date: '2027-03-14', start_time: '20:00', end_time: '23:30',
    place_name: 'Bar Pepe', place_address: 'Calle Mayor 1, Bilbao',
    gift_enabled: true, gift_suggested_amount: 20, gift_description: 'Un viaje', ...extra,
  } }));
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return r.body;
}
async function addPerson(evId, p) {
  return jsonOf(await call('POST', `/organizer/api/events/${evId}/attendees`, { user: A, body: p }));
}

test('sin sesión el panel no se abre; la ruta pública de un token inexistente da 404', async () => {
  assert.equal((await call('GET', '/organizer/api/events')).status, 401);
  assert.equal((await call('GET', '/organizer/')).status, 302);
  assert.equal((await call('GET', '/organizer/e/nada')).status, 404);
});

test('crear cumpleaños: pide de quién, pone título y siembra plantillas', async () => {
  const bad = await jsonOf(await call('POST', '/organizer/api/events', { user: A, body: { type: 'cumpleanos' } }));
  assert.equal(bad.status, 400);
  assert.equal((await call('POST', '/organizer/api/events', { user: A, body: { type: 'boda', honoree_name: 'X' } })).status, 400, 'tipo no habilitado');

  const b = await newEvent();
  assert.equal(b.event.title, '40 cumpleaños de Ana García');
  assert.deepEqual(b.templates.map(t => t.kind), ['invitacion', 'regalo', 'info', 'recordatorio', 'gracias']);
});

test('un organizador no ve ni toca los eventos de otro', async () => {
  const b = await newEvent();
  assert.equal((await call('GET', `/organizer/api/events/${b.event.id}`, { user: B })).status, 404);
  assert.equal((await call('PUT', `/organizer/api/events/${b.event.id}`, { user: B, body: { title: 'x' } })).status, 404);
  assert.equal((await call('POST', `/organizer/api/events/${b.event.id}/attendees`, { user: B, body: { name: 'x' } })).status, 404);
  assert.equal((await jsonOf(await call('GET', '/organizer/api/events', { user: B }))).body.length, 0);
});

test('asistentes: email repetido en el mismo evento → 409; pegar lista reconoce cada dato', async () => {
  const { event } = await newEvent();
  assert.equal((await addPerson(event.id, { name: 'Luis', email: 'luis@x.com', group_name: 'Carrera' })).status, 201);
  assert.equal((await addPerson(event.id, { name: 'Otro Luis', email: 'LUIS@x.com' })).status, 409);

  const r = await jsonOf(await call('POST', `/organizer/api/events/${event.id}/attendees/bulk`, { user: A, body: {
    group_name: 'Pueblo',
    text: 'Marta Ruiz; 600 11 22 33; marta@x.com\nkoldo@x.com\t+34 611 222 333\tKoldo\tFamilia\n;;\n600999888',
  } }));
  assert.equal(r.body.added, 2);
  assert.deepEqual(r.body.skipped.map(s => s.line), [4], 'la línea vacía se ignora; la de sólo teléfono no tiene nombre');
  const people = Object.fromEntries(r.body.bundle.attendees.map(a => [a.name, a]));
  assert.equal(people['Marta Ruiz'].group_name, 'Pueblo');
  assert.equal(people['Marta Ruiz'].wa_number, '34600112233');
  assert.equal(people.Koldo.group_name, 'Familia');
  assert.equal(people.Koldo.email, 'koldo@x.com');
});

test('la página pública no enseña contactos ni enlaces personales', async () => {
  const { event } = await newEvent();
  const p = (await addPerson(event.id, { name: 'Pepa Secreta', email: 'pepa@x.com', phone: '600123123', group_name: 'Carrera' })).body;
  const pepa = p.attendees.find(a => a.name === 'Pepa Secreta');
  await call('PUT', `/organizer/api/events/${event.id}/attendees/${pepa.id}`, { user: A, body: { rsvp: 'yes', notes: 'nota privada' } });

  const token = event.public_token;
  const raw = await (await call('GET', `/organizer/api/public/e/${token}`)).text();
  for (const secret of ['pepa@x.com', '600123123', pepa.token, 'nota privada', 'ana.org@test.com']) {
    assert.ok(!raw.includes(secret), `filtra ${secret}`);
  }
  const pub = JSON.parse(raw);
  assert.equal(pub.event.date_text, 'domingo 14 de marzo de 2027');
  assert.deepEqual(pub.guests, [{ name: 'Pepa Secreta', group: 'Carrera', companions: 0 }]);
  assert.deepEqual(pub.groups, ['Carrera']);

  await call('PUT', `/organizer/api/events/${event.id}`, { user: A, body: { show_guest_list: false } });
  assert.equal((await jsonOf(await call('GET', `/organizer/api/public/e/${token}`))).body.guests, null);
});

test('inscripción pública: crea y devuelve el enlace; con un email ya apuntado NO cambia nada', async () => {
  const { event } = await newEvent();
  const url = `/organizer/api/public/e/${event.public_token}/signup`;
  sent.length = 0;
  const r1 = await jsonOf(await call('POST', url, { body: { name: 'Iker', email: 'iker@x.com', group_name: 'Pueblo', rsvp: 'yes', companions: 1, gift: 'yes', gift_amount: '15,5' } }));
  assert.equal(r1.body.status, 'created');
  assert.match(r1.body.token, /^[a-f0-9]{32}$/);
  await new Promise(r => setTimeout(r, 50));
  assert.ok(sent.some(m => m.to === 'iker@x.com' && m.text.includes(`/organizer/i/${r1.body.token}`)), 'le llega su enlace');
  assert.ok(sent.some(m => m.to === 'ana.org@test.com' && /Nueva inscripción: Iker/.test(m.subject)), 'aviso al organizador');

  const r2 = await jsonOf(await call('POST', url, { body: { name: 'Impostor', email: 'IKER@x.com', rsvp: 'no' } }));
  assert.equal(r2.body.status, 'exists');
  assert.ok(!('token' in r2.body), 'no entrega el enlace de otro');
  const me = (await jsonOf(await call('GET', `/organizer/api/public/i/${r1.body.token}`))).body.me;
  assert.equal(me.rsvp, 'yes');
  assert.equal(me.name, 'Iker');
  assert.equal(me.gift_amount, 15.5);

  assert.equal((await call('POST', url, { body: { name: 'Sin email' } })).status, 400);
  await call('PUT', `/organizer/api/events/${event.id}`, { user: A, body: { allow_signup: false } });
  assert.equal((await call('POST', url, { body: { name: 'Tarde', email: 'tarde@x.com' } })).status, 403);
});

test('enlace personal: responder, y las cifras salen bien (acompañantes, regalo con importe sugerido)', async () => {
  const { event } = await newEvent();
  await addPerson(event.id, { name: 'Uno', group_name: 'Familia' });
  await addPerson(event.id, { name: 'Dos', group_name: 'Familia' });
  const bundle = (await addPerson(event.id, { name: 'Tres', group_name: 'Carrera' })).body;
  const tok = n => bundle.attendees.find(a => a.name === n).token;

  const resp = async (n, body) => jsonOf(await call('POST', `/organizer/api/public/i/${tok(n)}/respond`, { body }));
  await resp('Uno', { rsvp: 'yes', companions: 2, gift: 'yes', gift_amount: 30 });
  await resp('Dos', { rsvp: 'yes', gift: 'yes' });
  const r = await resp('Tres', { rsvp: 'no', companions: 5, gift: 'no', gift_amount: 99, name: 'Hackeado' });
  assert.equal(r.body.me.companions, 0, 'si no viene, sin acompañantes');
  assert.equal(r.body.me.gift_amount, null);
  assert.equal(r.body.me.name, 'Tres', 'el nombre no se cambia desde el enlace');

  const s = (await jsonOf(await call('GET', `/organizer/api/events/${event.id}`, { user: A }))).body.stats;
  assert.equal(s.invited, 3);
  assert.equal(s.yes, 2);
  assert.equal(s.people, 4, 'Uno + 2 acompañantes + Dos');
  assert.equal(s.gift_yes, 2);
  assert.equal(s.gift_total, 50, '30 + 20 sugeridos');
  assert.deepEqual(s.groups.map(g => [g.group, g.people]), [['Carrera', 0], ['Familia', 4]]);
});

test('votaciones: una opción o varias, cerrada no admite votos, y sólo las del propio evento', async () => {
  const { event } = await newEvent();
  const other = (await newEvent()).event;
  const bundle = (await addPerson(event.id, { name: 'Vota' })).body;
  const t = bundle.attendees[0].token;
  await call('POST', `/organizer/api/events/${event.id}/polls`, { user: A, body: { question: '¿Cena o comida?', options: ['Cena', 'Comida', ''] } });
  await call('POST', `/organizer/api/events/${event.id}/polls`, { user: A, body: { question: '¿Qué días?', options: ['Vie', 'Sáb', 'Dom'], multiple: true } });
  const foreign = (await jsonOf(await call('POST', `/organizer/api/events/${other.id}/polls`, { user: A, body: { question: 'Ajena', options: ['a', 'b'] } }))).body.polls[0];
  assert.equal((await call('POST', `/organizer/api/events/${event.id}/polls`, { user: A, body: { question: 'Una', options: ['a'] } })).status, 400);

  const polls = (await jsonOf(await call('GET', `/organizer/api/public/i/${t}`))).body.polls;
  assert.equal(polls[0].options.length, 2, 'la opción vacía no cuenta');
  const vote = (poll_id, choices) => call('POST', `/organizer/api/public/i/${t}/vote`, { body: { poll_id, choices } });
  await vote(polls[0].id, [0, 1]);
  let r = (await jsonOf(await vote(polls[1].id, [0, 2, 2, 7]))).body.polls;
  assert.deepEqual(r[0].mine, [0], 'pregunta de una sola respuesta');
  assert.deepEqual(r[1].mine, [0, 2]);
  r = (await jsonOf(await vote(polls[0].id, [1]))).body.polls;
  assert.deepEqual(r[0].options.map(o => o.votes), [0, 1], 'cambiar el voto no suma dos');

  assert.equal((await vote(foreign.id, [0])).status, 404);
  await call('PUT', `/organizer/api/events/${event.id}/polls/${polls[0].id}`, { user: A, body: { closed: true } });
  assert.equal((await vote(polls[0].id, [0])).status, 409);
});

test('opiniones: cada invitado borra sólo las suyas; el organizador, cualquiera', async () => {
  const { event } = await newEvent();
  await addPerson(event.id, { name: 'Uno' });
  const bundle = (await addPerson(event.id, { name: 'Dos' })).body;
  const [t1, t2] = ['Uno', 'Dos'].map(n => bundle.attendees.find(a => a.name === n).token);
  const c = (await jsonOf(await call('POST', `/organizer/api/public/i/${t1}/comments`, { body: { text: '¡Qué ganas!' } }))).body.comments[0];
  assert.equal(c.mine, true);
  const seen = (await jsonOf(await call('DELETE', `/organizer/api/public/i/${t2}/comments/${c.id}`))).body.comments;
  assert.equal(seen.length, 1, 'otro invitado no la borra');
  assert.equal(seen[0].mine, false);
  const left = (await jsonOf(await call('DELETE', `/organizer/api/events/${event.id}/comments/${c.id}`, { user: A }))).body.comments;
  assert.equal(left.length, 0);
});

test('mensajes: cada invitado con su enlace en WhatsApp, y el de grupo abre el selector', async () => {
  const { event, templates } = await newEvent();
  const bundle = (await addPerson(event.id, { name: 'Luis Pérez', phone: '600 11 22 33', email: 'luis@x.com' })).body;
  await addPerson(event.id, { name: 'Sin Teléfono' });
  const inv = templates.find(t => t.kind === 'invitacion');
  const r = (await jsonOf(await call('POST', `/organizer/api/events/${event.id}/render`, { user: A, body: { template_id: inv.id } }))).body;
  const luis = r.attendees.find(x => x.attendee_id === bundle.attendees[0].id);
  assert.match(luis.body, /^¡Hola Luis!/);
  assert.ok(luis.body.includes(`https://hub.test/organizer/i/${bundle.attendees[0].token}`));
  assert.match(luis.whatsapp_url, /^https:\/\/wa\.me\/34600112233\?text=/);
  assert.ok(luis.mailto_url.startsWith('mailto:luis@x.com?subject='));
  assert.equal(r.attendees.find(x => x.attendee_id !== luis.attendee_id).whatsapp_url, null);
  assert.match(r.group.whatsapp_url, /^https:\/\/wa\.me\/\?text=/);
  assert.ok(r.group.body.includes(`https://hub.test/organizer/e/${event.public_token}`), 'al grupo, el enlace público');
});

test('enviar emails: personalizados, con .ics, y quien no tiene email sale como fallo', async () => {
  const { event, templates } = await newEvent();
  await addPerson(event.id, { name: 'Con Email', email: 'con@x.com' });
  const bundle = (await addPerson(event.id, { name: 'Sin Email' })).body;
  sent.length = 0;
  const info = templates.find(t => t.kind === 'info');
  const r = (await jsonOf(await call('POST', `/organizer/api/events/${event.id}/send-email`, { user: A, body: {
    template_id: info.id, attendee_ids: bundle.attendees.map(a => a.id),
  } }))).body;
  assert.equal(r.sent, 1);
  assert.equal(r.failed, 1);
  assert.equal(r.results.find(x => !x.ok).error, 'Sin email');
  const m = sent.find(x => x.to === 'con@x.com');
  assert.equal(m.replyTo, 'ana.org@test.com');
  assert.match(m.subject, /40 cumpleaños de Ana García/);
  assert.match(m.text, /domingo 14 de marzo de 2027/);
  const ics = m.attachments.find(a => a.filename === 'evento.ics');
  assert.match(ics.content, /DTSTART;TZID=Europe\/Madrid:20270314T200000/);
  const contacted = r.bundle.attendees.find(a => a.name === 'Con Email');
  assert.ok(contacted.last_contacted_at, 'queda marcado como contactado');
  assert.equal(r.bundle.messages[0].status, 'sent');
});

test('exportar CSV: separado por ; con BOM, y sin fórmulas que Excel ejecute', async () => {
  const { event } = await newEvent();
  await addPerson(event.id, { name: '=HYPERLINK("x")', phone: '+34 600 000 000' });
  const r = await call('GET', `/organizer/api/events/${event.id}/export.csv`, { user: A });
  const text = await r.text();
  assert.equal(r.status, 200);
  assert.ok(text.replace(/^\uFEFF/, '').startsWith('Nombre;Grupo;'));
  assert.ok(text.includes(`"'=HYPERLINK(""x"")"`));
  assert.ok(text.includes("'+34 600 000 000"));
});

test('foto: se sube cualquier imagen, se sirve en JPEG por el enlace público, y no por el nombre', async () => {
  const { event } = await newEvent();
  const png = await sharp({ create: { width: 1600, height: 1200, channels: 3, background: '#f80' } }).png().toBuffer();
  const fd = new FormData();
  fd.append('photo', new Blob([png], { type: 'image/png' }), 'cara.png');
  const r = await fetch(`${base}/organizer/api/events/${event.id}/photo`, { method: 'POST', headers: { Cookie: A.cookie }, body: fd });
  assert.equal(r.status, 200);
  const b = await r.json();
  const img = await fetch(base + b.event.photo_url);
  assert.equal(img.headers.get('content-type'), 'image/jpeg');
  const meta = await sharp(Buffer.from(await img.arrayBuffer())).metadata();
  assert.ok(meta.width <= 900, 'reducida');
  const bad = new FormData();
  bad.append('photo', new Blob([Buffer.from('no soy una imagen')], { type: 'image/png' }), 'x.png');
  assert.equal((await fetch(`${base}/organizer/api/events/${event.id}/photo`, { method: 'POST', headers: { Cookie: A.cookie }, body: bad })).status, 400);
});

test('calendario .ics público', async () => {
  const { event } = await newEvent();
  const r = await call('GET', `/organizer/e/${event.public_token}/calendario.ics`);
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /text\/calendar/);
  assert.match(await r.text(), /SUMMARY:40 cumpleaños de Ana García/);
});

test('las páginas cargan los scripts y estilos que referencian (lo que pide el navegador)', async () => {
  const { event } = await newEvent();
  for (const [p, user] of [['/organizer/', A], [`/organizer/e/${event.public_token}`, null]]) {
    const html = await (await call('GET', p, { user })).text();
    const refs = [...html.matchAll(/(?:src|href)="(\/organizer\/[^"]+)"/g)].map(m => m[1]);
    assert.ok(refs.length >= 2, `${p} referencia sus ficheros`);
    for (const ref of refs) assert.equal((await call('GET', ref, { user })).status, 200, `${p} → ${ref}`);
  }
});
