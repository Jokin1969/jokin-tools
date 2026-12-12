process.env.DB_PATH = ':memory:';
process.env.RECORDATORIOS_PASSWORD = 'una-clave-de-prueba';
const test = require('node:test');
const assert = require('node:assert');
const d = require('../db');
const S = require('../servicio');
const A = require('../auth');
const { revisar } = require('../cron');
const { construir } = require('../correo');

const base = { apellidos: '', telefono: '', email: '', nac_dia: null, nac_mes: null, nac_anio: null, genero: null, tono: 'general', no_escribir: 0, motivo: '', notas: '', listas: [] };
const lista = Number(d.crearLista('Año Nuevo'));
const ana = Number(d.crearPersona({ ...base, nombre: 'Ana', genero: 'f', telefono: '600111222', nac_dia: 31, nac_mes: 12, nac_anio: 1966, tono: 'personal', listas: [lista] }));
const luis = Number(d.crearPersona({ ...base, nombre: 'Luis', genero: 'm', telefono: '611222333', nac_dia: 29, nac_mes: 2, nac_anio: 1980, listas: [lista] }));
const eva = Number(d.crearPersona({ ...base, nombre: 'Eva', telefono: '622333444', nac_dia: 31, nac_mes: 12, no_escribir: 1, motivo: 'Lo pidió', listas: [lista] }));
const cumple = d.ocasiones().find((o) => o.tipo === 'cumple');
const nochevieja = Number(d.crearOcasion({ nombre: 'Año Nuevo', dia: 31, mes: 12, anio: null, hora: '12:00', lista_id: lista, activa: 1 }));
const dia = { anio: 2026, mes: 12, dia: 31, iso: '2026-12-31' };

test('cumpleaños: sale quien cumple ese día, con su edad y el mensaje de su tono', () => {
  const dest = S.destinatarios(d.ocasion(cumple.id), dia);
  assert.deepStrictEqual(dest.map((x) => x.id), [ana]);
  assert.strictEqual(dest[0].edad, 60);
  assert.strictEqual(dest[0].mensaje, 'Muy personal');
  assert.match(dest[0].texto, /^¡Felicidades, Ana!/);
  assert.strictEqual(dest[0].wa, '34600111222');
});

test('quien nació un 29 de febrero sale el 28 en año no bisiesto', () => {
  const f = { anio: 2027, mes: 2, dia: 28, iso: '2027-02-28' };
  assert.deepStrictEqual(S.destinatarios(d.ocasion(cumple.id), f).map((x) => x.id), [luis]);
});

test('fecha fija: va a su lista, y «no escribirle» no entra nunca', () => {
  const dest = S.destinatarios(d.ocasion(nochevieja), dia);
  assert.deepStrictEqual(dest.map((x) => x.id).sort(), [ana, luis].sort());
  assert.ok(!dest.some((x) => x.id === eva));
});

test('un envío por persona, ocasión y año; el segundo no pisa el primero', () => {
  assert.strictEqual(d.apuntarEnvio(nochevieja, ana, 2026, 'whatsapp', 'primero', 'General'), true);
  assert.strictEqual(d.apuntarEnvio(nochevieja, ana, 2026, 'whatsapp', 'segundo', 'General'), false);
  assert.strictEqual(d.historialDe(ana)[0].texto, 'primero');
  assert.strictEqual(d.apuntarEnvio(nochevieja, ana, 2027, 'whatsapp', 'otro año', ''), true);
  assert.strictEqual(d.recuentos().find((r) => r.persona_id === ana).total, 2);
  d.quitarEnvio(nochevieja, ana, 2027);
});

test('el aviso sale a su hora, una sola vez, y no si no queda nadie', async () => {
  const mandados = [];
  const enviar = async (o) => { mandados.push(o.nombre); };
  await revisar({ ...dia, hora: '08:00' }, enviar);
  assert.deepStrictEqual(mandados, []);                       // aún no es la hora de ninguno
  await revisar({ ...dia, hora: '08:30' }, enviar);
  assert.deepStrictEqual(mandados, ['Cumpleaños']);
  await Promise.all(Array.from({ length: 5 }, () => revisar({ ...dia, hora: '12:01' }, enviar)));
  assert.deepStrictEqual(mandados, ['Cumpleaños', 'Año Nuevo']); // cada uno una vez
  d.apuntarEnvio(nochevieja, luis, 2027, 'whatsapp', '', '');
  d.apuntarEnvio(nochevieja, ana, 2027, 'whatsapp', '', '');
  d.apuntarEnvio(cumple.id, ana, 2027, 'whatsapp', '', '');
  await revisar({ anio: 2027, mes: 12, dia: 31, iso: '2027-12-31', hora: '13:00' }, enviar);
  assert.strictEqual(mandados.length, 2);                     // todos escritos: no hay correo
});

test('por defecto: uno por tono, y al borrarlo pasa a otro', () => {
  const id = Number(d.guardarMensaje(nochevieja, { titulo: 'Familia', texto: 'Feliz año, #nombre#', tono: 'personal', por_defecto: 1 }));
  let ms = d.ocasion(nochevieja).mensajes.filter((m) => m.tono === 'personal');
  assert.deepStrictEqual(ms.filter((m) => m.por_defecto).map((m) => m.id), [id]);
  assert.strictEqual(S.destinatarios(d.ocasion(nochevieja), { ...dia, anio: 2028 }).find((x) => x.id === ana).texto, 'Feliz año, Ana');
  d.borrarMensaje(nochevieja, id);
  ms = d.ocasion(nochevieja).mensajes.filter((m) => m.tono === 'personal');
  assert.strictEqual(ms.filter((m) => m.por_defecto).length, 1);
});

test('el correo no lleva el teléfono, y el testigo no se puede inventar', () => {
  const o = d.ocasion(nochevieja);
  const m = construir(o, { ...dia, anio: 2028, iso: '2028-12-31' }, S.destinatarios(o, { ...dia, anio: 2028 }));
  assert.ok(!m.html.includes('600111222') && !m.html.includes('611222333'));
  assert.match(m.html, /\/recordatorios\/enviar\/\d+-\d+-2028-[0-9a-f]{32}/);
  const t = A.testigo(nochevieja, ana, 2028);
  assert.deepStrictEqual(A.leerTestigo(t), { ocasionId: nochevieja, personaId: ana, anio: 2028 });
  assert.strictEqual(A.leerTestigo(t.replace(/.$/, (c) => (c === '0' ? '1' : '0'))), null);
  assert.strictEqual(A.leerTestigo(`${nochevieja}-${luis}-2028-${t.split('-')[3]}`), null);
});

test('resumen y calendario cuentan a quien se va a felicitar', () => {
  const r = S.resumen({ anio: 2026, mes: 12, dia: 31, iso: '2026-12-31' });
  assert.strictEqual(r.felicitables, 2);
  assert.strictEqual(r.noEscribir, 1);
  assert.deepStrictEqual(r.atrasados.map((a) => a.id), [luis]);
  const meses = S.calendario({ anio: 2026, mes: 12, dia: 31 });
  assert.strictEqual(meses.length, 2);
  assert.strictEqual(meses[1].mes, 1);
  assert.strictEqual(meses[0].primerDia, 1);                  // el 1/12/2026 es martes
  const d31 = meses[0].dias[30];
  assert.deepStrictEqual(d31.cumples.map((c) => c.id), [ana]);
  assert.deepStrictEqual(d31.ocasiones.map((o) => o.nombre), ['Año Nuevo']);
});
