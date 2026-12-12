// Recordatorios por HTTP: la puerta, el aislamiento entre usuarios, el botón
// público del correo y el camino entero de una tanda. «Hoy» sale del mismo
// reloj que usa la app (ahoraEnMadrid), nunca de una fecha escrita.
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { useTempDb, makeUser } = require('./helpers');

useTempDb();
process.env.SMTP_USER = 'hub@test.local';
process.env.SMTP_PASS = 'x';
process.env.BASE_URL = 'https://hub.test';
const store = require('../apps/auth/store');
const L = require('../apps/recordatorios/logica');
const T = require('../apps/recordatorios/testigo');
const correo = require('../apps/recordatorios/correo');
const app = require('../server');

const enviados = [];
correo.ponerTransporte({ sendMail: async (m) => { enviados.push(m); return { messageId: 'x' }; } });

let base, server, A, B, SIN;
before(async () => {
  await new Promise((r) => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}`;
  A = makeUser(store, 'ana.rec@test.com');
  B = makeUser(store, 'beto.rec@test.com');
  SIN = makeUser(store, 'sin.rec@test.com');
  store.db.prepare(`UPDATE users SET apps = 'bitacora' WHERE id = ?`).run(SIN.id);
  for (const u of [A, B, SIN]) u.cookie = `jt_sid=${store.createSession(u.id).sid}`;
});
after(() => { try { server.close(); } catch { /* ignore */ } });

function call(method, p, { user, body } = {}) {
  const h = {};
  if (user) h.Cookie = user.cookie;
  if (body !== undefined) h['Content-Type'] = 'application/json';
  return fetch(base + p, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' });
}
const j = async (r) => ({ status: r.status, body: await r.json() });
const R = '/recordatorios';
const dos = (n) => String(n).padStart(2, '0');

test('sin sesión no se abre nada; sin permiso de la app, tampoco', async () => {
  assert.equal((await call('GET', `${R}/api/panel`)).status, 401);
  assert.equal((await call('GET', `${R}/api/personas`)).status, 401);
  assert.equal((await call('GET', `${R}/api/registro.csv`)).status, 401);
  assert.equal((await call('POST', `${R}/api/personas`, { body: { nombre: 'X' } })).status, 401);
  assert.equal((await call('GET', `${R}/`)).status, 302);
  assert.equal((await call('GET', `${R}/api/panel`, { user: SIN })).status, 403);
  assert.equal((await call('GET', `${R}/enviar/1-1-2026-${'0'.repeat(32)}`)).status, 404);
});

test('al entrar existe la ocasión de cumpleaños con un mensaje por tono', async () => {
  const r = await j(await call('GET', `${R}/api/ocasiones`, { user: A }));
  assert.equal(r.status, 200);
  assert.equal(r.body.length, 1);
  assert.equal(r.body[0].tipo, 'cumple');
  assert.deepEqual(r.body[0].mensajes.filter((m) => !m.via && !m.redondo && !m.grupo).map((m) => m.tono).sort(), ['cercano', 'general', 'personal']);
  // …otro, corto, para felicitar en un grupo…
  assert.equal(r.body[0].mensajes.filter((m) => m.grupo).length, 1);
  // …otro para los cumpleaños redondos…
  assert.equal(r.body[0].mensajes.filter((m) => m.redondo).length, 1);
  // …y uno más «para transmitir», para quien recibe el mensaje a través de otra persona.
  assert.equal(r.body[0].mensajes.filter((m) => m.via).length, 1);
  assert.ok(r.body[0].mensajes.every((m) => m.por_defecto));
});

test('una persona: validaciones, y otro usuario ni la ve ni la toca', async () => {
  assert.equal((await call('POST', `${R}/api/personas`, { user: A, body: { nombre: '' } })).status, 400);
  assert.equal((await call('POST', `${R}/api/personas`, { user: A, body: { nombre: 'X', nacimiento: '31/02/1990' } })).status, 400);
  assert.equal((await call('POST', `${R}/api/personas`, { user: A, body: { nombre: 'X', no_escribir: true } })).status, 400, 'no escribir pide motivo');
  const c = await j(await call('POST', `${R}/api/personas`, { user: A, body: { nombre: 'Marta', apellidos: 'Ruiz', telefono: '600 11 22 33', nacimiento: '12/03/1970', tono: 'cercano' } }));
  assert.equal(c.status, 201);
  const id = c.body.id;
  assert.deepEqual((await j(await call('GET', `${R}/api/personas`, { user: B }))).body, []);
  assert.equal((await call('PUT', `${R}/api/personas/${id}`, { user: B, body: { nombre: 'Pisada' } })).status, 404);
  assert.equal((await call('PATCH', `${R}/api/personas/${id}/tono`, { user: B, body: { tono: 'general' } })).status, 404);
  await call('DELETE', `${R}/api/personas/${id}`, { user: B });
  assert.deepEqual((await j(await call('GET', `${R}/api/personas/${id}/historial`, { user: B }))).body, []);
  const mias = (await j(await call('GET', `${R}/api/personas`, { user: A }))).body;
  assert.equal(mias.length, 1);
  assert.equal(mias[0].nombre, 'Marta');
  assert.equal(mias[0].tono, 'cercano');
  assert.equal(mias[0].nac_anio, 1970);
});

test('la tanda de hoy: aviso, mensaje por tono, envío apuntado una vez y registro', async () => {
  const hoy = L.ahoraEnMadrid();
  const lista = (await j(await call('POST', `${R}/api/listas`, { user: A, body: { nombre: 'Amigos' } }))).body.id;
  const imp = await j(await call('POST', `${R}/api/personas/importar`, { user: A, body: {
    texto: `Nombre\tApellidos\tTeléfono\tNacimiento\nPepa\tSanz\t611000111\t${dos(hoy.dia)}/${dos(hoy.mes)}/${hoy.anio - 50}\nRaúl\tGil\t622000222\t`,
    lista_id: lista, tono: 'personal' } }));
  assert.equal(imp.body.nuevas, 2);
  assert.equal((await call('POST', `${R}/api/ocasiones`, { user: A, body: { nombre: 'X', dia: 31, mes: 2, hora: '10:00' } })).status, 400);
  assert.equal((await call('POST', `${R}/api/ocasiones`, { user: A, body: { nombre: 'X', dia: 1, mes: 2, hora: '25:00' } })).status, 400);
  const oc = await j(await call('POST', `${R}/api/ocasiones`, { user: A, body: { nombre: 'Saludo', dia: hoy.dia, mes: hoy.mes, hora: '00:00', lista_id: lista } }));
  assert.equal(oc.status, 201);
  assert.equal((await call('GET', `${R}/api/tanda/${oc.body.id}`, { user: B })).status, 404);

  const panel = (await j(await call('GET', `${R}/api/panel`, { user: A }))).body;
  assert.deepEqual(panel.ocasionesHoy.map((o) => o.nombre).sort(), ['Cumpleaños', 'Saludo']);
  const cumple = panel.ocasionesHoy.find((o) => o.tipo === 'cumple');
  assert.equal(cumple.destinatarios.length, 1);
  assert.equal(cumple.destinatarios[0].edad, 50);
  assert.equal(panel.calendario.length, 2);

  const tanda = (await j(await call('GET', `${R}/api/tanda/${oc.body.id}`, { user: A }))).body;
  assert.equal(tanda.destinatarios.length, 2);
  const pepa = tanda.destinatarios.find((x) => x.nombre === 'Pepa');
  assert.equal(pepa.mensaje, 'Muy personal');
  assert.equal(pepa.wa, '34611000111');

  enviados.length = 0;
  const av = await j(await call('POST', `${R}/api/ocasiones/${oc.body.id}/aviso`, { user: A }));
  assert.equal(av.status, 200, JSON.stringify(av.body));
  assert.equal(enviados.length, 1);
  assert.equal(enviados[0].to, 'ana.rec@test.com');
  assert.ok(!enviados[0].html.includes('611000111'), 'el correo no lleva teléfonos');

  const cuerpo = { ocasion_id: oc.body.id, persona_id: pepa.id, anio: hoy.anio, canal: 'whatsapp', texto: 'Hola, Pepa, a mi manera', mensaje: 'Muy personal' };
  assert.equal((await call('POST', `${R}/api/envios`, { user: B, body: cuerpo })).status, 404);
  const e1 = await j(await call('POST', `${R}/api/envios`, { user: A, body: cuerpo }));
  assert.equal(e1.body.nuevo, true);
  assert.match(e1.body.wa, /^https:\/\/wa\.me\/34611000111\?text=Hola/);
  const e2 = await j(await call('POST', `${R}/api/envios`, { user: A, body: { ...cuerpo, texto: 'otra vez' } }));
  assert.equal(e2.body.nuevo, false);

  const reg = (await j(await call('GET', `${R}/api/registro`, { user: A }))).body;
  assert.equal(reg.length, 1);
  assert.equal(reg[0].texto, 'Hola, Pepa, a mi manera');
  assert.deepEqual((await j(await call('GET', `${R}/api/registro`, { user: B }))).body, []);
  const csv = await (await call('GET', `${R}/api/registro.csv`, { user: A })).text();
  assert.ok(csv.includes('"Pepa";"Sanz";"Saludo"'));
  const veces = (await j(await call('GET', `${R}/api/personas`, { user: A }))).body.find((p) => p.id === pepa.id);
  assert.equal(veces.veces, 1);
});

test('el botón del correo: apunta y redirige a WhatsApp, sin sesión y sin enseñar nada', async () => {
  const hoy = L.ahoraEnMadrid();
  const ocs = (await j(await call('GET', `${R}/api/ocasiones`, { user: A }))).body;
  const saludo = ocs.find((o) => o.nombre === 'Saludo');
  const tanda = (await j(await call('GET', `${R}/api/tanda/${saludo.id}`, { user: A }))).body;
  const raul = tanda.destinatarios.find((x) => x.nombre === 'Raúl');
  assert.equal(raul.enviado, null);

  const t = T.testigo(saludo.id, raul.id, hoy.anio);
  const mal = await call('GET', `${R}/enviar/${t.slice(0, -1)}${t.endsWith('0') ? '1' : '0'}`);
  assert.equal(mal.status, 404);
  assert.ok(!(await mal.text()).includes('Raúl'));
  assert.equal((await call('GET', `${R}/enviar/${T.testigo(saludo.id, raul.id, hoy.anio - 1)}`)).status, 404, 'el de otro año no vale');

  const r = await call('GET', `${R}/enviar/${t}`);
  assert.equal(r.status, 303);
  assert.match(r.headers.get('location'), /^https:\/\/wa\.me\/34622000222\?text=/);
  await call('GET', `${R}/enviar/${t}`);                       // pulsarlo dos veces no cuenta dos veces
  const reg = (await j(await call('GET', `${R}/api/registro`, { user: A }))).body;
  assert.equal(reg.filter((e) => e.nombre === 'Raúl').length, 1);

  // Si entretanto se marca «no escribirle», el botón ya no abre WhatsApp.
  await call('PUT', `${R}/api/personas/${raul.id}`, { user: A, body: { nombre: 'Raúl', apellidos: 'Gil', telefono: '622000222', no_escribir: true, motivo: 'Lo pidió' } });
  assert.equal((await call('GET', `${R}/enviar/${t}`)).status, 409);
});

test('mensajes: se editan, uno por defecto por tono, y no se toca la ocasión de otro', async () => {
  const oc = (await j(await call('GET', `${R}/api/ocasiones`, { user: A }))).body.find((o) => o.tipo === 'cumple');
  assert.equal((await call('POST', `${R}/api/ocasiones/${oc.id}/mensajes`, { user: B, body: { titulo: 'x', texto: 'y' } })).status, 404);
  assert.equal((await call('POST', `${R}/api/ocasiones/${oc.id}/mensajes`, { user: A, body: { titulo: '', texto: 'y' } })).status, 400);
  const n = await j(await call('POST', `${R}/api/ocasiones/${oc.id}/mensajes`, { user: A, body: { titulo: 'Familia', texto: 'Felicidades, querid# #nombre#', tono: 'personal', por_defecto: true } }));
  assert.equal(n.status, 201);
  const ms = (await j(await call('GET', `${R}/api/ocasiones`, { user: A }))).body.find((o) => o.id === oc.id).mensajes;
  assert.deepEqual(ms.filter((m) => m.tono === 'personal' && m.por_defecto).map((m) => m.id), [n.body.id]);
  assert.equal((await call('DELETE', `${R}/api/ocasiones/${oc.id}`, { user: A })).status, 200);
  assert.ok((await j(await call('GET', `${R}/api/ocasiones`, { user: A }))).body.some((o) => o.tipo === 'cumple'), 'la de cumpleaños no se borra');
});

test('importar un vCard: solo quienes tienen cumpleaños, y sin repetir a quien ya está', async () => {
  const vcf = ['BEGIN:VCARD', 'VERSION:3.0', 'N:Lasa;Jon;;;', 'TEL;type=CELL:655000111', 'BDAY:1975-06-20', 'END:VCARD',
    'BEGIN:VCARD', 'VERSION:3.0', 'FN:Taller Mecánico', 'TEL:944000111', 'END:VCARD',
    'BEGIN:VCARD', 'VERSION:3.0', 'N:Sanz;Pepa;;;', 'TEL;type=CELL:+34 611 000 111', 'BDAY:1970-01-01', 'END:VCARD'].join('\r\n');
  const antes = (await j(await call('GET', `${R}/api/personas`, { user: A }))).body.length;
  const p = await j(await call('POST', `${R}/api/personas/importar`, { user: A, body: { texto: vcf, solo_con_fecha: true, probar: true } }));
  assert.deepEqual(p.body.nuevas.map((x) => x.nombre), ['Jon']);   // Pepa ya estaba (mismo móvil); el taller no tiene fecha
  assert.equal(p.body.repetidas, 1);
  assert.equal(p.body.sinFecha, 1);
  assert.equal((await j(await call('GET', `${R}/api/personas`, { user: A }))).body.length, antes, 'probar no guarda');
  const h = await j(await call('POST', `${R}/api/personas/importar`, { user: A, body: { texto: vcf, solo_con_fecha: true } }));
  assert.equal(h.body.nuevas, 1);
  const jon = (await j(await call('GET', `${R}/api/personas`, { user: A }))).body.find((x) => x.nombre === 'Jon');
  assert.deepEqual([jon.apellidos, jon.nac_dia, jon.nac_mes, jon.nac_anio], ['Lasa', 20, 6, 1975]);
});

test('los teléfonos se guardan con su prefijo y cada persona dice su país', async () => {
  const c = await j(await call('POST', `${R}/api/personas`, { user: B, body: { nombre: 'Nora', telefono: '699 888 777', nacimiento: '01/01/1980' } }));
  const f = await j(await call('POST', `${R}/api/personas`, { user: B, body: { nombre: 'Pierre', telefono: '0033 6 11 22 33 44', nacimiento: '02/02/1981' } }));
  assert.equal(c.status, 201); assert.equal(f.status, 201);
  const ps = (await j(await call('GET', `${R}/api/personas`, { user: B }))).body;
  const nora = ps.find((p) => p.nombre === 'Nora'), pierre = ps.find((p) => p.nombre === 'Pierre');
  assert.equal(nora.telefono, '+34 699 88 87 77');
  assert.equal(nora.pais.iso, 'ES');
  assert.equal(pierre.telefono, '+33 611223344');
  assert.equal(pierre.pais.iso, 'FR');
  // Un teléfono guardado de antes sin prefijo se corrige al abrir la pantalla.
  const store2 = require('../apps/auth/store');
  store2.db.prepare(`UPDATE rec_personas SET telefono = '699888777' WHERE id = ?`).run(nora.id);
  assert.equal((await call('GET', `${R}/`, { user: B })).status, 200);
  const otra = (await j(await call('GET', `${R}/api/personas`, { user: B }))).body.find((p) => p.id === nora.id);
  assert.equal(otra.telefono, '+34 699 88 87 77');
});

test('a un menor se le escribe a través de otra persona: otro teléfono y otro mensaje', async () => {
  const U2 = makeUser(store, 'via.rutas@test.com');
  U2.cookie = `jt_sid=${store.createSession(U2.id).sid}`;
  const oc = (await j(await call('GET', `${R}/api/ocasiones`, { user: U2 }))).body[0];
  // Sin teléfono del intermediario, o sin su nombre, no se guarda.
  const datos = { nombre: 'Leo', apellidos: 'Ruiz', nacimiento: '31/12/2015', genero: 'm' };
  assert.equal((await call('POST', `${R}/api/personas`, { user: U2, body: { ...datos, via_nombre: 'Marta' } })).status, 400);
  assert.equal((await call('POST', `${R}/api/personas`, { user: U2, body: { ...datos, via_telefono: '622333444' } })).status, 400);
  const alta = await j(await call('POST', `${R}/api/personas`, { user: U2, body: { ...datos, via_nombre: 'Marta', via_relacion: 'su madre', via_telefono: '622333444' } }));
  assert.equal(alta.status, 201);

  const anio = L.ahoraEnMadrid().anio;
  const t = (await j(await call('GET', `${R}/api/tanda/${oc.id}?fecha=${anio}-12-31`, { user: U2 }))).body;
  const leo = t.destinatarios.find((x) => x.id === alta.body.id);
  // Leo no tiene teléfono: no hay camino directo, solo el de su madre.
  assert.equal(leo.wa, null);
  assert.equal(leo.tieneWhatsapp, false);
  assert.equal(leo.via.nombre, 'Marta');
  assert.equal(leo.via.relacion, 'su madre');
  assert.equal(leo.via.wa, '34622333444');
  assert.match(leo.via.texto, /^¡Hola, Marta! Hoy es el cumpleaños de Leo\./);
  assert.ok(oc.mensajes.find((m) => m.id === leo.via.mensaje_id).via);
  // El mensaje directo, si algún día tiene teléfono, sería el suyo y no el de su madre.
  assert.ok(!oc.mensajes.find((m) => m.id === leo.mensaje_id).via);

  // El WhatsApp sale hacia el teléfono de la madre, y consta felicitado Leo.
  const e = await j(await call('POST', `${R}/api/envios`, { user: U2, body: { ocasion_id: oc.id, persona_id: leo.id, anio, canal: 'via', texto: leo.via.texto } }));
  assert.match(e.body.wa, /^https:\/\/wa\.me\/34622333444\?text=/);
  const h = (await j(await call('GET', `${R}/api/personas/${leo.id}/historial`, { user: U2 }))).body;
  assert.equal(h.length, 1);
});

test('el intermediario se puede elegir de la lista y su teléfono se lee siempre de su ficha', async () => {
  const U3 = makeUser(store, 'elegir.rutas@test.com');
  U3.cookie = `jt_sid=${store.createSession(U3.id).sid}`;
  const oc = (await j(await call('GET', `${R}/api/ocasiones`, { user: U3 }))).body[0];
  const alta = async (body) => (await j(await call('POST', `${R}/api/personas`, { user: U3, body }))).body.id;
  const marta = await alta({ nombre: 'Marta', apellidos: 'Ruiz', telefono: '622333444', nacimiento: '01/03/1985' });
  const sinTel = await alta({ nombre: 'Paco', nacimiento: '02/03/1980' });
  const nino = { nombre: 'Leo', apellidos: 'Ruiz', nacimiento: '31/12/2015' };
  // No vale alguien sin teléfono, ni de otro usuario, ni uno mismo.
  assert.equal((await call('POST', `${R}/api/personas`, { user: U3, body: { ...nino, via_persona_id: sinTel } })).status, 400);
  assert.equal((await call('POST', `${R}/api/personas`, { user: U3, body: { ...nino, via_persona_id: 999999 } })).status, 400);
  const leo = await alta({ ...nino, via_persona_id: marta, via_relacion: 'su madre' });
  assert.equal((await call('PUT', `${R}/api/personas/${leo}`, { user: U3, body: { ...nino, via_persona_id: leo } })).status, 400);

  const anio = L.ahoraEnMadrid().anio;
  const deLeo = async () => (await j(await call('GET', `${R}/api/tanda/${oc.id}?fecha=${anio}-12-31`, { user: U3 }))).body.destinatarios.find((x) => x.id === leo);
  assert.equal((await deLeo()).via.wa, '34622333444');
  assert.equal((await deLeo()).via.nombre, 'Marta');
  assert.equal((await deLeo()).via.relacion, 'su madre');
  // Marta cambia de número: vale también para Leo sin tocar su ficha.
  assert.equal((await call('PUT', `${R}/api/personas/${marta}`, { user: U3, body: { nombre: 'Marta', apellidos: 'Ruiz', telefono: '699000111', nacimiento: '01/03/1985' } })).status, 200);
  assert.equal((await deLeo()).via.wa, '34699000111');
  // Si se borra a Marta, queda lo último que se guardó en la ficha de Leo.
  assert.equal((await call('DELETE', `${R}/api/personas/${marta}`, { user: U3 })).status, 200);
  const fichas = (await j(await call('GET', `${R}/api/personas`, { user: U3 }))).body;
  assert.equal(fichas.find((x) => x.id === leo).via_persona_id, null);
  assert.equal((await deLeo()).via.nombre, 'Marta');
});

test('quien tiene un grupo en su ficha puede felicitarse en el grupo, con su mensaje y sin número', async () => {
  const U4 = makeUser(store, 'grupo.rutas@test.com');
  U4.cookie = `jt_sid=${store.createSession(U4.id).sid}`;
  const oc = (await j(await call('GET', `${R}/api/ocasiones`, { user: U4 }))).body[0];
  const alta = async (body) => (await j(await call('POST', `${R}/api/personas`, { user: U4, body }))).body.id;
  const pepe = await alta({ nombre: 'Pepe', apellidos: 'Pérez', telefono: '600111222', nacimiento: '31/12/1977', grupo: 'Familia' });
  const sola = await alta({ nombre: 'Sara', telefono: '600333444', nacimiento: '31/12/1979' });
  const anio = L.ahoraEnMadrid().anio;
  const t = (await j(await call('GET', `${R}/api/tanda/${oc.id}?fecha=${anio}-12-31`, { user: U4 }))).body.destinatarios;
  const p = t.find((x) => x.id === pepe);
  assert.equal(p.grupo.nombre, 'Familia');
  assert.equal(p.grupo.mensaje, 'Para el grupo');
  assert.equal(p.grupo.texto, '¡Felicidades, Pepe! 🎉');
  assert.ok(oc.mensajes.find((m) => m.id === p.grupo.mensaje_id).grupo);
  // El mensaje directo sigue siendo el suyo, no el del grupo.
  assert.equal(p.wa, '34600111222');
  assert.ok(!oc.mensajes.find((m) => m.id === p.mensaje_id).grupo);
  assert.equal(t.find((x) => x.id === sola).grupo, null);

  // El botón del correo: sin entrar, apunta y abre WhatsApp sin número, con el texto.
  const T = require('../apps/recordatorios/testigo');
  const r = await fetch(`${base}${R}/enviar-grupo/${T.testigo(oc.id, pepe, anio)}`, { redirect: 'manual' });
  assert.equal(r.status, 303);
  assert.equal(r.headers.get('location'), `https://wa.me/?text=${encodeURIComponent('¡Felicidades, Pepe! 🎉')}`);
  const h = (await j(await call('GET', `${R}/api/personas/${pepe}/historial`, { user: U4 }))).body;
  assert.equal(h.length, 1);
  assert.equal(h[0].canal, 'grupo');
  // Quien no tiene grupo no tiene ese botón.
  assert.equal((await fetch(`${base}${R}/enviar-grupo/${T.testigo(oc.id, sola, anio)}`, { redirect: 'manual' })).status, 409);
  assert.equal((await fetch(`${base}${R}/enviar-grupo/nada.de.nada`, { redirect: 'manual' })).status, 404);
});

test('con teléfono propio, intermediario y grupo hay tres caminos, cada uno con su mensaje y su botón', async () => {
  const U5 = makeUser(store, 'tres.rutas@test.com');
  U5.cookie = `jt_sid=${store.createSession(U5.id).sid}`;
  const oc = (await j(await call('GET', `${R}/api/ocasiones`, { user: U5 }))).body[0];
  const alta = async (body) => (await j(await call('POST', `${R}/api/personas`, { user: U5, body }))).body.id;
  const enrique = await alta({ nombre: 'Enrique', apellidos: 'Villar', telefono: '611000111', nacimiento: '05/05/1975' });
  const hijo = await alta({ nombre: 'Iker', apellidos: 'Villar', telefono: '622000222', nacimiento: '31/12/2009', via_persona_id: enrique, via_relacion: 'su padre', grupo: 'Familia Villar' });
  const anio = L.ahoraEnMadrid().anio;
  const x = (await j(await call('GET', `${R}/api/tanda/${oc.id}?fecha=${anio}-12-31`, { user: U5 }))).body.destinatarios.find((p) => p.id === hijo);
  assert.equal(x.wa, '34622000222');
  assert.match(x.texto, /^¡Feliz cumpleaños, Iker!/);
  assert.equal(x.via.wa, '34611000111');
  assert.match(x.via.texto, /^¡Hola, Enrique! Hoy es el cumpleaños de Iker\./);
  assert.equal(x.grupo.texto, '¡Felicidades, Iker! 🎉');

  const T = require('../apps/recordatorios/testigo');
  const boton = async (ruta) => { const r = await fetch(`${base}${R}/${ruta}/${T.testigo(oc.id, hijo, anio)}`, { redirect: 'manual' }); return [r.status, decodeURIComponent(r.headers.get('location') || '')]; };
  const [e1, a1] = await boton('enviar-via');
  assert.equal(e1, 303);
  assert.match(a1, /^https:\/\/wa\.me\/34611000111\?text=¡Hola, Enrique!/);
  const [e2, a2] = await boton('enviar');
  assert.equal(e2, 303);
  assert.match(a2, /^https:\/\/wa\.me\/34622000222\?text=¡Feliz cumpleaños, Iker!/);
  const [e3, a3] = await boton('enviar-grupo');
  assert.equal(e3, 303);
  assert.equal(a3, 'https://wa.me/?text=¡Felicidades, Iker! 🎉');
  // Consta una sola vez, por el primer camino que se pulsó.
  const h = (await j(await call('GET', `${R}/api/personas/${hijo}/historial`, { user: U5 }))).body;
  assert.equal(h.length, 1);
  assert.equal(h[0].canal, 'via');
  // Quien no tiene intermediario no tiene ese botón.
  assert.equal((await fetch(`${base}${R}/enviar-via/${T.testigo(oc.id, enrique, anio)}`, { redirect: 'manual' })).status, 409);
});
