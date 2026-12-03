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
  assert.equal(people['Marta Ruiz'].first_name, 'Marta');
  assert.equal(people['Marta Ruiz'].last_name, 'Ruiz');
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
  assert.deepEqual(pub.guests, [{ name: 'Pepa Secreta', group: 'Carrera' }]);
  assert.equal(pub.event.organizer, null, 'sin nombre en la cuenta no se cae al email');
  store.db.prepare('UPDATE users SET name = ? WHERE id = ?').run('Ana Organizadora', A.id);
  assert.equal((await jsonOf(await call('GET', `/organizer/api/public/e/${token}`))).body.event.organizer, 'Ana Organizadora');
  store.db.prepare("UPDATE users SET name = '' WHERE id = ?").run(A.id);
  assert.deepEqual(pub.groups, ['Carrera']);

  await call('PUT', `/organizer/api/events/${event.id}`, { user: A, body: { show_guest_list: false } });
  assert.equal((await jsonOf(await call('GET', `/organizer/api/public/e/${token}`))).body.guests, null);
});

const SIGNUP = { first_name: 'Iker', last_name: 'Ugarte Lasa', email: 'iker@x.com', phone: '633 444 555', relationship: 'Amigo de la carrera', consent: true };

test('inscripción: pide nombre, apellidos, móvil, email, relación y la aceptación; apuntarse es venir', async () => {
  const { event } = await newEvent();
  const url = `/organizer/api/public/e/${event.public_token}/signup`;
  for (const [k, v] of [['first_name', ''], ['last_name', ''], ['relationship', ' '], ['email', 'no'], ['phone', '12'], ['consent', undefined], ['consent', 'true']]) {
    const r = await jsonOf(await call('POST', url, { body: { ...SIGNUP, [k]: v } }));
    assert.equal(r.status, 400, `${k}=${v}`);
  }
  assert.equal((await jsonOf(await call('GET', `/organizer/api/events/${event.id}`, { user: A }))).body.attendees.length, 0, 'nada a medias');

  sent.length = 0;
  const r1 = await jsonOf(await call('POST', url, { body: { ...SIGNUP, rsvp: 'no', gift: 'yes', group_name: 'Colado' } }));
  assert.equal(r1.body.status, 'created');
  assert.match(r1.body.token, /^[a-f0-9]{32}$/);
  await new Promise(r => setTimeout(r, 50));
  assert.ok(sent.some(m => m.to === 'iker@x.com' && m.text.includes(`/organizer/i/${r1.body.token}`)), 'le llega su enlace');
  assert.ok(sent.some(m => m.to === 'ana.org@test.com' && /Iker Ugarte Lasa se ha apuntado/.test(m.subject) && /Amigo de la carrera/.test(m.text)), 'aviso al organizador');

  const a = (await jsonOf(await call('GET', `/organizer/api/events/${event.id}`, { user: A }))).body.attendees[0];
  assert.equal(a.name, 'Iker Ugarte Lasa');
  assert.equal(a.relationship, 'Amigo de la carrera');
  assert.equal(a.rsvp, 'yes', 'apuntarse es venir');
  assert.equal(a.gift, 'pending', 'el regalo no se decide al apuntarse');
  assert.equal(a.group_name, null, 'el grupo lo pone el organizador');
  assert.ok(a.consent_at, 'queda la prueba de la aceptación');
  assert.equal(a.consent_version, odb.CONSENT_VERSION);
});

test('inscripción con un email ya apuntado: NO cambia nada y no entrega el enlace', async () => {
  const { event } = await newEvent();
  const url = `/organizer/api/public/e/${event.public_token}/signup`;
  const r1 = await jsonOf(await call('POST', url, { body: SIGNUP }));
  const r2 = await jsonOf(await call('POST', url, { body: { ...SIGNUP, first_name: 'Impostor', email: 'IKER@x.com' } }));
  assert.equal(r2.body.status, 'exists');
  assert.ok(!('token' in r2.body));
  const me = (await jsonOf(await call('GET', `/organizer/api/public/i/${r1.body.token}`))).body.me;
  assert.equal(me.first_name, 'Iker');

  await call('PUT', `/organizer/api/events/${event.id}`, { user: A, body: { allow_signup: false } });
  assert.equal((await call('POST', url, { body: { ...SIGNUP, email: 'tarde@x.com' } })).status, 403);
});

test('a quien metió el organizador se le pide aceptar antes de guardar nada suyo', async () => {
  const { event } = await newEvent();
  const t = (await addPerson(event.id, { name: 'Manual Pérez' })).body.attendees[0].token;
  const r = await jsonOf(await call('POST', `/organizer/api/public/i/${t}/respond`, { body: { rsvp: 'yes' } }));
  assert.equal(r.status, 403);
  assert.equal(r.body.consent_required, true);
  assert.equal((await call('POST', `/organizer/api/public/i/${t}/comments`, { body: { text: 'hola' } })).status, 403);
  const ok = await jsonOf(await call('POST', `/organizer/api/public/i/${t}/respond`, { body: { rsvp: 'yes', consent: true } }));
  assert.equal(ok.status, 200);
  assert.equal(ok.body.me.consented, true);
  assert.equal(ok.body.me.rsvp, 'yes');
});

test('enlace personal: cada persona cuenta por sí misma y el regalo suma con el importe sugerido', async () => {
  const { event } = await newEvent();
  await addPerson(event.id, { name: 'Uno', group_name: 'Familia' });
  await addPerson(event.id, { name: 'Dos', group_name: 'Familia' });
  const bundle = (await addPerson(event.id, { name: 'Tres', group_name: 'Carrera' })).body;
  const tok = n => bundle.attendees.find(a => a.name === n).token;

  const resp = async (n, body) => jsonOf(await call('POST', `/organizer/api/public/i/${tok(n)}/respond`, { body: { consent: true, ...body } }));
  await resp('Uno', { rsvp: 'yes', gift: 'yes', gift_amount: 30 });
  await resp('Dos', { rsvp: 'yes', gift: 'yes' });
  const r = await resp('Tres', { rsvp: 'no', gift: 'no', gift_amount: 99, name: 'Hackeado', relationship: 'x' });
  assert.equal(r.body.me.gift_amount, null);
  assert.equal(r.body.me.name, 'Tres', 'el nombre no se cambia desde el enlace');
  assert.equal(r.body.me.relationship, null, 'la relación tampoco');

  const s = (await jsonOf(await call('GET', `/organizer/api/events/${event.id}`, { user: A }))).body.stats;
  assert.equal(s.invited, 3);
  assert.equal(s.yes, 2);
  assert.equal(s.people, 2);
  assert.equal(s.gift_yes, 2);
  assert.equal(s.gift_total, 50, '30 + 20 sugeridos');
  assert.deepEqual(s.groups.map(g => [g.group, g.people]), [['Carrera', 0], ['Familia', 2]]);
});

test('vínculos: «acompañante de», «amiga de»… sólo entre personas del mismo evento', async () => {
  const { event } = await newEvent();
  const other = (await newEvent()).event;
  const foreign = (await addPerson(other.id, { name: 'Ajena' })).body.attendees[0];
  await addPerson(event.id, { name: 'Luis Pérez' });
  const b = (await addPerson(event.id, { name: 'Marta Ruiz' })).body;
  const [luis, marta] = ['Luis Pérez', 'Marta Ruiz'].map(n => b.attendees.find(a => a.name === n));
  const add = async body => jsonOf(await call('POST', `/organizer/api/events/${event.id}/links`, { user: A, body }));
  assert.equal((await add({ attendee_id: marta.id, other_id: luis.id, kind: 'acompanante' })).status, 201);
  const r = await add({ attendee_id: marta.id, other_id: luis.id, kind: 'amistad' });
  assert.deepEqual(r.body.links.map(l => [l.attendee_id, l.kind, l.other_name]), [[marta.id, 'acompanante', 'Luis Pérez'], [marta.id, 'amistad', 'Luis Pérez']]);
  assert.equal((await add({ attendee_id: marta.id, other_id: marta.id, kind: 'amistad' })).status, 400);
  assert.equal((await add({ attendee_id: marta.id, other_id: foreign.id, kind: 'amistad' })).status, 404);
  assert.equal((await add({ attendee_id: marta.id, other_id: luis.id, kind: 'novio' })).status, 400);

  const csv = Buffer.from(await (await call('GET', `/organizer/api/events/${event.id}/export.csv`, { user: A })).arrayBuffer()).toString('utf8');
  assert.match(csv, /Marta;Ruiz;.*Acompañante de Luis Pérez, Amigo\/a de Luis Pérez/);

  const del = await jsonOf(await call('DELETE', `/organizer/api/events/${event.id}/attendees/${luis.id}`, { user: A }));
  assert.equal(del.body.links.length, 0, 'al quitar a Luis se van sus vínculos');
});

test('«Borrar mis datos»: el invitado se borra él solo, con sus votos y opiniones', async () => {
  const { event } = await newEvent();
  const r1 = await jsonOf(await call('POST', `/organizer/api/public/e/${event.public_token}/signup`, { body: { ...SIGNUP, email: 'borrar@x.com' } }));
  await call('POST', `/organizer/api/public/i/${r1.body.token}/comments`, { body: { text: 'algo' } });
  const r = await jsonOf(await call('DELETE', `/organizer/api/public/i/${r1.body.token}`));
  assert.deepEqual(r.body, { deleted: true });
  assert.equal((await call('GET', `/organizer/api/public/i/${r1.body.token}`)).status, 404);
  const b = (await jsonOf(await call('GET', `/organizer/api/events/${event.id}`, { user: A }))).body;
  assert.equal(b.attendees.length, 0);
  assert.equal(b.comments.length, 0);
});

test('la invitación vieja («dinos si vienes acompañado/a») se actualiza sólo si nadie la tocó', async () => {
  const { event, templates } = await newEvent();
  const inv = templates.find(t => t.kind === 'invitacion');
  odb.db.prepare('UPDATE org_templates SET body = ? WHERE id = ?').run(odb.LEGACY_INVITACION, inv.id);
  const edited = odb.saveTemplate(event.id, { name: 'Mía', body: odb.LEGACY_INVITACION + '\nPD: editada' });
  assert.equal(odb.migrateLegacyTemplates() >= 1, true);
  assert.ok(!odb.getTemplate(event.id, inv.id).body.includes('acompañado/a'));
  assert.ok(odb.getTemplate(event.id, inv.id).body.includes('{enlace_evento}'));
  assert.ok(odb.getTemplate(event.id, edited.id).body.includes('acompañado/a'), 'la editada no se toca');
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
  const vote = (poll_id, choices) => call('POST', `/organizer/api/public/i/${t}/vote`, { body: { poll_id, choices, consent: true } });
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
  const c = (await jsonOf(await call('POST', `/organizer/api/public/i/${t1}/comments`, { body: { text: '¡Qué ganas!', consent: true } }))).body.comments[0];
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
  assert.ok(text.replace(/^\uFEFF/, '').startsWith('Nombre;Apellidos;Relación;Grupo;'));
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

test('evento sorpresa: aviso en la página, en el WhatsApp, en el email al invitado y NO en el aviso al organizador', async () => {
  const b = await newEvent({ is_surprise: true });
  const { event, templates } = b;
  assert.ok(b.surprise_default.includes('Ana no sabe nada'));
  const pub = (await jsonOf(await call('GET', `/organizer/api/public/e/${event.public_token}`))).body;
  assert.match(pub.event.surprise_text, /Ana no sabe nada/);

  const inv = templates.find(t => t.kind === 'invitacion');
  const added = (await addPerson(event.id, { name: 'Luis Pérez', phone: '600112233', email: 'luis.s@x.com' })).body.attendees[0];
  const r = (await jsonOf(await call('POST', `/organizer/api/events/${event.id}/render`, { user: A, body: { template_id: inv.id } }))).body;
  assert.match(decodeURIComponent(r.attendees[0].whatsapp_url), /Ana no sabe nada/);
  assert.match(r.group.body, /Ana no sabe nada/);

  sent.length = 0;
  const gracias = templates.find(t => t.kind === 'gracias');
  await call('POST', `/organizer/api/events/${event.id}/send-email`, { user: A, body: { template_id: gracias.id, attendee_ids: [added.id] } });
  assert.match(sent[0].html, /Ana no sabe nada/, 'la franja va aunque la plantilla no lleve {sorpresa}');

  sent.length = 0;
  await call('POST', `/organizer/api/public/e/${event.public_token}/signup`, { body: { ...SIGNUP, email: 'sorpresa@x.com' } });
  await new Promise(res => setTimeout(res, 50));
  const toGuest = sent.find(x => x.to === 'sorpresa@x.com');
  const toOwner = sent.find(x => x.to === 'ana.org@test.com');
  assert.match(toGuest.text, /Ana no sabe nada/);
  assert.ok(!/no sabe nada/.test(toOwner.html), 'al organizador no hace falta avisarle');

  await call('PUT', `/organizer/api/events/${event.id}`, { user: A, body: { surprise_note: 'Ni una palabra a Ana.' } });
  assert.equal((await jsonOf(await call('GET', `/organizer/api/public/e/${event.public_token}`))).body.event.surprise_text, 'Ni una palabra a Ana.');
  await call('PUT', `/organizer/api/events/${event.id}`, { user: A, body: { is_surprise: false } });
  assert.equal((await jsonOf(await call('GET', `/organizer/api/public/e/${event.public_token}`))).body.event.surprise_text, null);
});

test('{sorpresa} se añade a las plantillas de antes UNA vez: si se quita, no vuelve', async () => {
  const { event, templates } = await newEvent();
  const reg = templates.find(t => t.kind === 'regalo');
  odb.db.prepare('UPDATE org_templates SET body = ? WHERE id = ?').run('Hola {nombre}:\n\nAntes no avisaba.', reg.id);
  odb.db.prepare("DELETE FROM org_meta WHERE key = 'tpl_sorpresa_v1'").run();
  assert.ok(odb.migrateSurpriseTemplates() >= 1);
  assert.equal(odb.getTemplate(event.id, reg.id).body, 'Hola {nombre}:\n\n{sorpresa}\n\nAntes no avisaba.');
  odb.db.prepare('UPDATE org_templates SET body = ? WHERE id = ?').run('Sin aviso, a propósito.', reg.id);
  assert.equal(odb.migrateSurpriseTemplates(), 0);
  assert.equal(odb.getTemplate(event.id, reg.id).body, 'Sin aviso, a propósito.');
});


test('el enlace para apuntarse y el personal funcionan SIN cuenta; el panel y su API, no', async () => {
  const { event } = await newEvent();
  const r1 = await jsonOf(await call('POST', `/organizer/api/public/e/${event.public_token}/signup`, { body: { ...SIGNUP, email: 'sincuenta@x.com' } }));
  for (const p of [`/organizer/e/${event.public_token}`, `/organizer/api/public/e/${event.public_token}`, `/organizer/i/${r1.body.token}`, `/organizer/api/public/i/${r1.body.token}`]) {
    assert.equal((await call('GET', p)).status, 200, p);
  }
  for (const p of [`/organizer/api/events/${event.id}`, `/organizer/api/events/${event.id}/export.csv`, '/organizer/api/meta']) {
    assert.equal((await call('GET', p)).status, 401, p);
  }
  assert.equal((await call('POST', `/organizer/api/events/${event.id}/attendees`, { body: { name: 'x' } })).status, 401);
});

test('email al organizador por cada inscripción: todos los datos, «Responder» va a la persona, y nada sin escapar', async () => {
  const { event } = await newEvent();
  sent.length = 0;
  await call('POST', `/organizer/api/public/e/${event.public_token}/signup`, { body: {
    ...SIGNUP, first_name: '<b>Iker</b>', email: 'ficha@x.com', relationship: 'Primo & amigo',
  } });
  await new Promise(res => setTimeout(res, 50));
  const m = sent.find(x => x.to === 'ana.org@test.com');
  assert.match(m.subject, /se ha apuntado/);
  assert.equal(m.replyTo, 'ficha@x.com');
  assert.ok(!m.html.includes('<b>Iker</b>'), 'el nombre no se cuela como HTML');
  assert.ok(m.html.includes('&lt;b&gt;Iker&lt;/b&gt;'));
  for (const bit of ['Ugarte Lasa', 'href="tel:633444555"', 'href="mailto:ficha@x.com"', 'Primo &amp; amigo', 'Aceptó el uso de sus datos', 'https://wa.me/34633444555', '/organizer#/e/', '1 persona viene']) {
    assert.ok(m.html.includes(bit), bit);
  }
  assert.match(m.text, /Móvil: 633 444 555/);
  assert.match(m.html, />Regalo</, 'con el regalo activado, la fila sí está (el test de «apagado» no mira en falso)');

  await call('PUT', `/organizer/api/events/${event.id}`, { user: A, body: { notify_owner: false } });
  sent.length = 0;
  await call('POST', `/organizer/api/public/e/${event.public_token}/signup`, { body: { ...SIGNUP, email: 'callado@x.com' } });
  await new Promise(res => setTimeout(res, 50));
  assert.ok(!sent.some(x => x.to === 'ana.org@test.com'), 'con el aviso apagado, no llega');
});

test('nota de la fecha real: sólo si se marca, con propuesta calculada o con texto propio', async () => {
  const b = await newEvent({ event_date: '2027-03-20', honoree_birthday: '2027-03-27', is_surprise: true });
  const url = `/organizer/api/public/e/${b.event.public_token}`;
  assert.match(b.date_note_default, /cumpleaños de Ana es el sábado 27 de marzo de 2027, lo celebramos una semana antes para que sea una auténtica sorpresa/);
  assert.equal((await jsonOf(await call('GET', url))).body.event.date_note_text, null, 'sin marcar no sale');
  await call('PUT', `/organizer/api/events/${b.event.id}`, { user: A, body: { date_note_enabled: true } });
  assert.equal((await jsonOf(await call('GET', url))).body.event.date_note_text, b.date_note_default);
  await call('PUT', `/organizer/api/events/${b.event.id}`, { user: A, body: { date_note: 'Su cumple cae en Semana Santa.' } });
  assert.equal((await jsonOf(await call('GET', url))).body.event.date_note_text, 'Su cumple cae en Semana Santa.');
});

test('regalo apagado por defecto: ni en la página, ni en los emails, ni se guarda lo que llegue', async () => {
  const r = await jsonOf(await call('POST', '/organizer/api/events', { user: A, body: { type: 'cumpleanos', honoree_name: 'Nora Pérez' } }));
  const { event } = r.body;
  assert.equal(event.gift_enabled, 0);
  assert.equal((await jsonOf(await call('GET', `/organizer/api/public/e/${event.public_token}`))).body.event.gift_enabled, false);

  sent.length = 0;
  const s = await jsonOf(await call('POST', `/organizer/api/public/e/${event.public_token}/signup`, { body: { ...SIGNUP, email: 'fase1@x.com' } }));
  await new Promise(res => setTimeout(res, 50));
  const toGuest = sent.find(m => m.to === 'fase1@x.com');
  const toOwner = sent.find(m => m.to === 'ana.org@test.com');
  assert.ok(!/regalo/i.test(toGuest.text), toGuest.text);
  assert.ok(!/regalo/i.test(toOwner.text), toOwner.text);
  assert.ok(!/>Regalo</.test(toOwner.html), 'la ficha no lleva fila de regalo');

  sent.length = 0;
  const after = await jsonOf(await call('POST', `/organizer/api/public/i/${s.body.token}/respond`, { body: { gift: 'yes', gift_amount: 50 } }));
  await new Promise(res => setTimeout(res, 50));
  assert.equal(after.body.me.gift, 'pending', 'lo que llega del regalo se ignora');
  assert.equal(after.body.me.gift_amount, null);
  assert.ok(!sent.some(m => m.to === 'ana.org@test.com'), 'y no salta ningún aviso');

  await call('PUT', `/organizer/api/events/${event.id}`, { user: A, body: { gift_enabled: true } });
  const on = await jsonOf(await call('POST', `/organizer/api/public/i/${s.body.token}/respond`, { body: { gift: 'yes', gift_amount: 50 } }));
  assert.equal(on.body.me.gift, 'yes', 'activado, vuelve a funcionar');
});

test('el regalo que vino activado sin configurar se apaga una vez; el configurado se respeta', async () => {
  const sinConfig = (await jsonOf(await call('POST', '/organizer/api/events', { user: A, body: { type: 'cumpleanos', honoree_name: 'Uno', gift_enabled: true } }))).body.event;
  const conImporte = (await jsonOf(await call('POST', '/organizer/api/events', { user: A, body: { type: 'cumpleanos', honoree_name: 'Dos', gift_enabled: true, gift_suggested_amount: 15 } }))).body.event;
  odb.db.prepare("DELETE FROM org_meta WHERE key = 'gift_off_v1'").run();
  assert.ok(odb.migrateGiftOff() >= 1);
  assert.equal(odb.getEventById(sinConfig.id).gift_enabled, 0);
  assert.equal(odb.getEventById(conImporte.id).gift_enabled, 1);
  await call('PUT', `/organizer/api/events/${sinConfig.id}`, { user: A, body: { gift_enabled: true } });
  assert.equal(odb.migrateGiftOff(), 0, 'una sola vez: si lo activas tú, no se vuelve a apagar');
  assert.equal(odb.getEventById(sinConfig.id).gift_enabled, 1);
});


test('grupos al apuntarse: obligatorio si hay lista, «Otro» con texto libre, y llega en la ficha', async () => {
  const { event } = await newEvent({ signup_groups: 'Familia\n  Laboratorio actual \n\nfamilia\nOtro\nOtros colegas del trabajo' });
  const pub = (await jsonOf(await call('GET', `/organizer/api/public/e/${event.public_token}`))).body;
  assert.deepEqual(pub.event.signup_groups, ['Familia', 'Laboratorio actual', 'Otros colegas del trabajo'],
    'sin vacías ni repetidas, y «Otro» lo pone la página');

  const url = `/organizer/api/public/e/${event.public_token}/signup`;
  const sin = await jsonOf(await call('POST', url, { body: { ...SIGNUP, email: 'g0@x.com' } }));
  assert.equal(sin.status, 400);
  assert.match(sin.body.error, /grupo/);
  assert.equal((await call('POST', url, { body: { ...SIGNUP, email: 'g0@x.com', group_name: '   ' } })).status, 400);

  sent.length = 0;
  assert.equal((await jsonOf(await call('POST', url, { body: { ...SIGNUP, email: 'g1@x.com', group_name: 'Laboratorio actual' } }))).body.status, 'created');
  assert.equal((await jsonOf(await call('POST', url, { body: { ...SIGNUP, email: 'g2@x.com', group_name: 'Amigos del gimnasio' } }))).body.status, 'created');
  await new Promise(res => setTimeout(res, 50));
  const b = (await jsonOf(await call('GET', `/organizer/api/events/${event.id}`, { user: A }))).body;
  const byMail = Object.fromEntries(b.attendees.map(a => [a.email, a.group_name]));
  assert.equal(byMail['g1@x.com'], 'Laboratorio actual');
  assert.equal(byMail['g2@x.com'], 'Amigos del gimnasio', 'lo escrito en «Otro»');
  const g2 = b.attendees.find(a => a.email === 'g2@x.com');
  assert.equal((await jsonOf(await call('GET', `/organizer/api/public/i/${g2.token}`))).body.me.group_name, 'Amigos del gimnasio', 'y lo ve en «Tus datos»');
  assert.deepEqual(b.event.signup_groups_list, ['Familia', 'Laboratorio actual', 'Otros colegas del trabajo']);
  const ficha = sent.find(m => m.to === 'ana.org@test.com');
  assert.match(ficha.html, />Grupo<[\s\S]*Laboratorio actual/);

  await call('PUT', `/organizer/api/events/${event.id}`, { user: A, body: { signup_groups: '' } });
  assert.deepEqual((await jsonOf(await call('GET', `/organizer/api/public/e/${event.public_token}`))).body.event.signup_groups, [], 'vacío: no se pregunta');
  assert.equal((await jsonOf(await call('POST', url, { body: { ...SIGNUP, email: 'g3@x.com' } }))).body.status, 'created');
});

test('la lista del primer evento se carga UNA vez en los eventos que ya había; luego se respeta', async () => {
  const viejo = (await newEvent()).event;
  const conLista = (await newEvent({ signup_groups: 'Solo esta' })).event;
  odb.db.prepare("DELETE FROM org_meta WHERE key = 'signup_groups_seed_v1'").run();
  assert.ok(odb.seedSignupGroups() >= 1);
  assert.deepEqual(odb.signupGroups(odb.getEventById(viejo.id)), odb.FIRST_EVENT_GROUPS);
  assert.deepEqual(odb.signupGroups(odb.getEventById(conLista.id)), ['Solo esta']);
  await call('PUT', `/organizer/api/events/${viejo.id}`, { user: A, body: { signup_groups: '' } });
  assert.equal(odb.seedSignupGroups(), 0);
  assert.deepEqual(odb.signupGroups(odb.getEventById(viejo.id)), [], 'si la vacías tú, no vuelve');
});
