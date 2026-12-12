// Recordatorios: a quién toca escribir, con qué mensaje, y el aviso de cada día.
// Las fechas se pasan SIEMPRE como parámetro: nada aquí mira el reloj.
const { test } = require('node:test');
const assert = require('node:assert');
const { useTempDb, makeUser } = require('./helpers');

useTempDb();
const store = require('../apps/auth/store');
const d = require('../apps/recordatorios/db');
const S = require('../apps/recordatorios/servicio');
const L = require('../apps/recordatorios/logica');
const T = require('../apps/recordatorios/testigo');
const { revisar } = require('../apps/recordatorios/cron');
const { construir } = require('../apps/recordatorios/correo');

const U = makeUser(store, 'yo.rec@test.com').id;
const OTRO = makeUser(store, 'otro.rec@test.com').id;
d.asegurarUsuario(U);
d.asegurarUsuario(OTRO);

const base = { apellidos: '', telefono: '', email: '', nac_dia: null, nac_mes: null, nac_anio: null, genero: null, tono: 'general', no_escribir: 0, motivo: '', notas: '', listas: [] };
const lista = Number(d.crearLista(U, 'Año Nuevo'));
const ana = Number(d.crearPersona(U, { ...base, nombre: 'Ana', genero: 'f', telefono: '600111222', nac_dia: 31, nac_mes: 12, nac_anio: 1966, tono: 'personal', listas: [lista] }));
const luis = Number(d.crearPersona(U, { ...base, nombre: 'Luis', genero: 'm', telefono: '611222333', nac_dia: 29, nac_mes: 2, nac_anio: 1980, listas: [lista] }));
const eva = Number(d.crearPersona(U, { ...base, nombre: 'Eva', telefono: '622333444', nac_dia: 31, nac_mes: 12, no_escribir: 1, motivo: 'Lo pidió', listas: [lista] }));
const ajena = Number(d.crearPersona(OTRO, { ...base, nombre: 'Ajena', telefono: '633444555', nac_dia: 31, nac_mes: 12, nac_anio: 1990 }));
const cumple = d.ocasiones(U).find((o) => o.tipo === 'cumple');
const nochevieja = Number(d.crearOcasion(U, { nombre: 'Año Nuevo', dia: 31, mes: 12, anio: null, hora: '12:00', lista_id: lista, activa: 1 }));
const dia = { anio: 2026, mes: 12, dia: 31, iso: '2026-12-31' };

test('cumpleaños: sale quien cumple ese día, con su edad y el mensaje de su tono', () => {
  const dest = S.destinatarios(U, d.ocasion(U, cumple.id), dia);
  assert.deepStrictEqual(dest.map((x) => x.id), [ana]);
  assert.strictEqual(dest[0].edad, 60);
  // Cumple 60, que es redondo: le sale el mensaje de los cumpleaños redondos…
  assert.strictEqual(dest[0].mensaje, 'Cumpleaños redondo');
  assert.match(dest[0].texto, /^¡Muchísimas felicidades, Ana! 60 años/);
  assert.strictEqual(dest[0].wa, '34600111222');
  // …y al año siguiente, con 61, vuelve el de su tono.
  const sig = S.destinatarios(U, d.ocasion(U, cumple.id), { anio: 2027, mes: 12, dia: 31, iso: '2027-12-31' });
  assert.strictEqual(sig[0].edad, 61);
  assert.strictEqual(sig[0].mensaje, 'Muy personal');
  assert.match(sig[0].texto, /^¡Felicidades, Ana!/);
});

test('quien nació un 29 de febrero sale el 28 en año no bisiesto', () => {
  const f = { anio: 2027, mes: 2, dia: 28, iso: '2027-02-28' };
  assert.deepStrictEqual(S.destinatarios(U, d.ocasion(U, cumple.id), f).map((x) => x.id), [luis]);
});

test('fecha fija: va a su lista, y «no escribirle» no entra nunca', () => {
  const dest = S.destinatarios(U, d.ocasion(U, nochevieja), dia);
  assert.deepStrictEqual(dest.map((x) => x.id).sort(), [ana, luis].sort());
  assert.ok(!dest.some((x) => x.id === eva));
});

test('lo de un usuario no existe para otro', () => {
  assert.strictEqual(d.persona(OTRO, ana), undefined);
  assert.strictEqual(d.ocasion(OTRO, nochevieja), null);
  assert.deepStrictEqual(d.personas(OTRO).map((p) => p.id), [ajena]);
  assert.strictEqual(d.cambiarMiembros(OTRO, lista, [ajena], true), false);
  d.cambiarMiembros(U, lista, [ajena], true);               // una persona ajena no entra en mi lista
  assert.ok(!S.destinatarios(U, d.ocasion(U, nochevieja), dia).some((x) => x.id === ajena));
  assert.strictEqual(d.actualizarPersona(OTRO, ana, { ...base, nombre: 'Pisada' }), false);
  assert.strictEqual(d.persona(U, ana).nombre, 'Ana');
});

test('un envío por persona, ocasión y año; el segundo no pisa el primero', () => {
  assert.strictEqual(d.apuntarEnvio(nochevieja, ana, 2026, 'whatsapp', 'primero', 'General'), true);
  assert.strictEqual(d.apuntarEnvio(nochevieja, ana, 2026, 'whatsapp', 'segundo', 'General'), false);
  assert.strictEqual(d.historialDe(U, ana)[0].texto, 'primero');
  assert.deepStrictEqual(d.historialDe(OTRO, ana), []);
  assert.strictEqual(d.apuntarEnvio(nochevieja, ana, 2027, 'whatsapp', 'otro año', ''), true);
  assert.strictEqual(d.recuentos(U).find((r) => r.persona_id === ana).total, 2);
  d.quitarEnvio(nochevieja, ana, 2027);
});

test('el aviso sale a su hora, una sola vez, y no si no queda nadie', async () => {
  const mandados = [];
  const enviar = async (uid, o) => { mandados.push(`${uid}:${o.nombre}`); };
  await revisar({ ...dia, hora: '08:00' }, enviar);
  assert.deepStrictEqual(mandados, []);                       // aún no es la hora de ninguno
  await revisar({ ...dia, hora: '08:30' }, enviar);
  assert.deepStrictEqual(mandados.sort(), [`${OTRO}:Cumpleaños`, `${U}:Cumpleaños`].sort());
  await Promise.all(Array.from({ length: 5 }, () => revisar({ ...dia, hora: '12:01' }, enviar)));
  assert.strictEqual(mandados.filter((m) => m === `${U}:Año Nuevo`).length, 1);
  assert.strictEqual(mandados.length, 3);                     // cada uno una vez
  d.apuntarEnvio(nochevieja, luis, 2027, 'whatsapp', '', '');
  d.apuntarEnvio(nochevieja, ana, 2027, 'whatsapp', '', '');
  d.apuntarEnvio(cumple.id, ana, 2027, 'whatsapp', '', '');
  d.apuntarEnvio(d.ocasiones(OTRO)[0].id, ajena, 2027, 'whatsapp', '', '');
  await revisar({ anio: 2027, mes: 12, dia: 31, iso: '2027-12-31', hora: '13:00' }, enviar);
  assert.strictEqual(mandados.length, 3);                     // todos escritos: no hay correo
});

test('por defecto: uno por tono, y al borrarlo pasa a otro', () => {
  const id = Number(d.guardarMensaje(nochevieja, { titulo: 'Familia', texto: 'Feliz año, #nombre#', tono: 'personal', por_defecto: 1 }));
  let ms = d.ocasion(U, nochevieja).mensajes.filter((m) => m.tono === 'personal');
  assert.deepStrictEqual(ms.filter((m) => m.por_defecto).map((m) => m.id), [id]);
  assert.strictEqual(S.destinatarios(U, d.ocasion(U, nochevieja), { ...dia, anio: 2028 }).find((x) => x.id === ana).texto, 'Feliz año, Ana');
  d.borrarMensaje(nochevieja, id);
  ms = d.ocasion(U, nochevieja).mensajes.filter((m) => m.tono === 'personal');
  assert.strictEqual(ms.filter((m) => m.por_defecto).length, 1);
});

test('el correo no lleva el teléfono, y el testigo no se puede inventar', () => {
  const o = d.ocasion(U, nochevieja);
  const m = construir(o, { ...dia, anio: 2028, iso: '2028-12-31' }, S.destinatarios(U, o, { ...dia, anio: 2028 }));
  assert.ok(!m.html.includes('600111222') && !m.html.includes('611222333'));
  assert.match(m.html, /\/recordatorios\/enviar\/\d+-\d+-2028-[0-9a-f]{32}/);
  const t = T.testigo(nochevieja, ana, 2028);
  assert.deepStrictEqual(T.leerTestigo(t), { ocasionId: nochevieja, personaId: ana, anio: 2028 });
  assert.strictEqual(T.leerTestigo(t.replace(/.$/, (c) => (c === '0' ? '1' : '0'))), null);
  assert.strictEqual(T.leerTestigo(`${nochevieja}-${luis}-2028-${t.split('-')[3]}`), null);
});

test('resumen y calendario cuentan a quien se va a felicitar', () => {
  const r = S.resumen(U, { anio: 2026, mes: 12, dia: 31, iso: '2026-12-31' });
  assert.strictEqual(r.felicitables, 2);
  assert.strictEqual(r.noEscribir, 1);
  assert.deepStrictEqual(r.atrasados.map((a) => a.id), [luis]);
  const meses = S.calendario(U, { anio: 2026, mes: 12, dia: 31 });
  assert.strictEqual(meses.length, 2);
  assert.strictEqual(meses[1].mes, 1);
  assert.strictEqual(meses[0].primerDia, 1);                  // el 1/12/2026 es martes
  const d31 = meses[0].dias[30];
  assert.deepStrictEqual(d31.cumples.map((c) => c.id), [ana]);
  assert.deepStrictEqual(d31.ocasiones.map((o) => o.nombre), ['Año Nuevo']);
});

test('el listado ordena sin que las tildes manden a nadie al final', () => {
  const uid = makeUser(store, 'orden.rec@test.com').id;
  for (const [nombre, apellidos] of [['Zoe', ''], ['Óscar', ''], ['Ángela', ''], ['Ana', 'Ruiz'], ['ana', 'Álvarez'], ['Pedro', '']]) {
    d.crearPersona(uid, { ...base, nombre, apellidos });
  }
  assert.deepStrictEqual(d.personas(uid).map((p) => `${p.nombre} ${p.apellidos}`.trim()),
    ['ana Álvarez', 'Ana Ruiz', 'Ángela', 'Óscar', 'Pedro', 'Zoe']);
});

test('el mensaje por defecto distingue a quien se le escribe a través de otra persona', () => {
  const uid = makeUser(store, 'via.rec@test.com').id;
  d.asegurarUsuario(uid);
  const o = d.ocasiones(uid).find((x) => x.tipo === 'cumple');
  const directo = { ...base, nombre: 'Ana', tono: 'personal' };
  const menor = { ...base, nombre: 'Leo', tono: 'personal', via_nombre: 'Marta', via_telefono: '622333444' };
  assert.strictEqual(S.mensajePara(o, directo).via, 0);
  assert.strictEqual(S.mensajePara(o, directo).tono, 'personal');
  assert.strictEqual(S.mensajePara(o, menor).via, 1);
  assert.strictEqual(S.telefonoDe(menor), '622333444');
  assert.strictEqual(S.telefonoDe({ ...directo, telefono: '600111222' }), '600111222');
  // Un «para transmitir» nuevo de su tono pasa a ser el suyo, sin tocar los directos.
  d.guardarMensaje(o.id, { titulo: 'A la familia', texto: 'Hola, #destinatario#: un beso a #nombre#, que cumple #edad#.', tono: 'personal', por_defecto: 1, via: 1 });
  const o2 = d.ocasiones(uid).find((x) => x.tipo === 'cumple');
  assert.strictEqual(S.mensajePara(o2, menor).titulo, 'A la familia');
  assert.strictEqual(S.mensajePara(o2, directo).via, 0);
  assert.strictEqual(L.resolverFrase(S.mensajePara(o2, menor).texto, menor, 11), 'Hola, Marta: un beso a Leo, que cumple 11.');
  assert.ok(o2.mensajes.filter((m) => !m.via).every((m) => m.por_defecto));
});

test('en un cumpleaños redondo sale el mensaje redondo, y el resto de los años no', () => {
  const uid = makeUser(store, 'redondo.rec@test.com').id;
  d.asegurarUsuario(uid);
  const o = d.ocasiones(uid).find((x) => x.tipo === 'cumple');
  const ana = { ...base, nombre: 'Ana', tono: 'personal' };
  for (const edad of [18, 30, 50, 100]) assert.strictEqual(S.mensajePara(o, ana, edad).redondo, 1, `a los ${edad}`);
  for (const edad of [17, 19, 49, 51, 0, null]) assert.strictEqual(S.mensajePara(o, ana, edad).redondo, 0, `a los ${edad}`);
  assert.strictEqual(S.mensajePara(o, ana, 49).tono, 'personal');
  assert.strictEqual(L.resolverFrase(S.mensajePara(o, ana, 50).texto, ana, 50).startsWith('¡Muchísimas felicidades, Ana! 50 años'), true);
  // A quien va por intermediario no le sale el redondo directo: sigue el «para transmitir».
  const leo = { ...base, nombre: 'Leo', via_nombre: 'Marta', via_telefono: '622333444' };
  assert.strictEqual(S.mensajePara(o, leo, 18).via, 1);
  // Si se borra el mensaje redondo, a los 50 vuelve el de su tono.
  d.borrarMensaje(o.id, o.mensajes.find((m) => m.redondo).id);
  const o2 = d.ocasiones(uid).find((x) => x.tipo === 'cumple');
  assert.strictEqual(S.mensajePara(o2, ana, 50).tono, 'personal');
  assert.strictEqual(S.mensajePara(o2, ana, 50).redondo, 0);
});
