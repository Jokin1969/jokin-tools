const test = require('node:test');
const assert = require('node:assert');
const L = require('../apps/recordatorios/logica');

test('el 29 de febrero se felicita el 28 los años que no lo tienen', () => {
  assert.deepStrictEqual(L.diaDelCumple(2, 29, 2027), { mes: 2, dia: 28 });
  assert.deepStrictEqual(L.diaDelCumple(2, 29, 2028), { mes: 2, dia: 29 });
  assert.deepStrictEqual(L.diaDelCumple(3, 12, 2027), { mes: 3, dia: 12 });
});

test('la edad la decide el año; sin año de nacimiento no hay edad', () => {
  assert.strictEqual(L.edadQueCumple(1956, 2026), 70);
  assert.strictEqual(L.edadQueCumple(null, 2026), null);
});

test('las fechas se entienden escritas de varias maneras', () => {
  assert.deepStrictEqual(L.parseFecha('12/03/1956'), { dia: 12, mes: 3, anio: 1956 });
  assert.deepStrictEqual(L.parseFecha('1956-03-12'), { dia: 12, mes: 3, anio: 1956 });
  assert.deepStrictEqual(L.parseFecha('1-2-70'), { dia: 1, mes: 2, anio: 1970 });
  assert.deepStrictEqual(L.parseFecha('12/03'), { dia: 12, mes: 3, anio: null });
  assert.deepStrictEqual(L.parseFecha('29/02'), { dia: 29, mes: 2, anio: null });
  assert.strictEqual(L.parseFecha('31/02/1990'), null);
  assert.strictEqual(L.parseFecha('29/02/1990'), null);
  assert.strictEqual(L.parseFecha('hola'), null);
});

test('la frase resuelve el nombre, la edad y la vocal del género', () => {
  const f = '¡Felicidades, #nombre#! Querid# amig#, ya son #edad#.';
  assert.strictEqual(L.resolverFrase(f, { nombre: 'María Jesús', genero: 'f' }, 60), '¡Felicidades, María Jesús! Querida amiga, ya son 60.');
  assert.strictEqual(L.resolverFrase(f, { nombre: 'Luis', genero: 'm' }, 61), '¡Felicidades, Luis! Querido amigo, ya son 61.');
  assert.strictEqual(L.resolverFrase('Querid# #nombre#', { nombre: 'Alex', genero: null }), 'Querid@ Alex');
});

test('el teléfono sale como lo quiere WhatsApp', () => {
  assert.strictEqual(L.telefonoWa('642 21 74 64'), '34642217464');
  assert.strictEqual(L.telefonoWa('+34 642 21 74 64'), '34642217464');
  assert.strictEqual(L.telefonoWa('0033 6 12 34 56 78'), '33612345678');
  assert.strictEqual(L.telefonoWa('+1 (415) 555-0100'), '14155550100');
  assert.strictEqual(L.telefonoWa('123'), null);
  assert.strictEqual(L.telefonoWa(''), null);
  assert.strictEqual(L.enlaceWa('642217464', '¡Hola & adiós!'), 'https://wa.me/34642217464?text=%C2%A1Hola%20%26%20adi%C3%B3s!');
});

test('la hora es la de España, también en verano', () => {
  assert.strictEqual(L.ahoraEnMadrid(new Date('2026-12-31T11:00:00Z')).hora, '12:00');
  assert.strictEqual(L.ahoraEnMadrid(new Date('2026-07-01T10:00:00Z')).hora, '12:00');
  const noche = L.ahoraEnMadrid(new Date('2026-12-31T23:30:00Z'));
  assert.strictEqual(noche.iso, '2027-01-01');
  assert.strictEqual(noche.hora, '00:30');
});

test('importar: con cabecera, sin ella, y con errores', () => {
  const con = L.parsearImportacion('Apellidos\tNombre\tMóvil\tFecha de nacimiento\tSexo\nGarcía\tAna\t600111222\t12/03/1970\tMujer');
  assert.deepStrictEqual(con.filas[0], { nombre: 'Ana', apellidos: 'García', telefono: '600111222', email: '', genero: 'f', nac_dia: 12, nac_mes: 3, nac_anio: 1970 });
  const sin = L.parsearImportacion('Luis;Pérez;611222333;01/02;luis@example.com;H\n;Sin nombre;1;;;\nEva;"Ruiz, de";;99/99/1990;;');
  assert.strictEqual(sin.filas.length, 1);
  assert.strictEqual(sin.filas[0].genero, 'm');
  assert.strictEqual(sin.filas[0].nac_anio, null);
  assert.strictEqual(sin.errores.length, 2);
});

test('vCard: iPhone, Google y Android antiguo; móvil preferido y cumpleaños con y sin año', () => {
  const vcf = [
    'BEGIN:VCARD', 'VERSION:3.0', 'N:García López;Ana María;;;', 'FN:Ana María García López',
    'TEL;type=HOME;type=VOICE:944 00 00 00', 'item1.TEL;type=CELL;type=pref:+34 600 11 22 33',
    'EMAIL;type=INTERNET:ana@example.com', 'BDAY:1966-12-31', 'PHOTO;ENCODING=b;TYPE=JPEG:/9j/4AAQSkZJRgABAQ',
    ' AAAQABAAD/2wBD', 'NOTE:No debe entrar', 'END:VCARD',
    'BEGIN:VCARD', 'VERSION:3.0', 'N:Pérez;Luis;;;', 'TEL;type=CELL:611222333',
    'BDAY;X-APPLE-OMIT-YEAR=1604:1604-02-29', 'END:VCARD',
    'BEGIN:VCARD', 'VERSION:4.0', 'FN:Marta Ruiz', 'N:Ruiz\\; de la Torre;Marta;;;', 'TEL;VALUE=uri;TYPE=cell:tel:+33612345678',
    'BDAY:--0312', 'GENDER:F', 'END:VCARD',
    'BEGIN:VCARD', 'VERSION:2.1', 'N;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:Etxeberr=C3=ADa;I=C3=B1aki;;;',
    'TEL;CELL:622333444', 'BDAY:19800305', 'END:VCARD',
    'BEGIN:VCARD', 'VERSION:3.0', 'FN:Fontanería Paco', 'TEL:944111222', 'END:VCARD',
    'BEGIN:VCARD', 'VERSION:3.0', 'TEL:600000000', 'END:VCARD'
  ].join('\r\n');
  assert.ok(L.esVCard(vcf) && !L.esVCard('Nombre\tApellidos'));
  const { filas, errores } = L.parsearVCard(vcf);
  assert.deepStrictEqual(filas[0], { nombre: 'Ana María', apellidos: 'García López', telefono: '+34 600 11 22 33', email: 'ana@example.com', genero: null, nac_dia: 31, nac_mes: 12, nac_anio: 1966 });
  assert.deepStrictEqual([filas[1].nombre, filas[1].nac_dia, filas[1].nac_mes, filas[1].nac_anio], ['Luis', 29, 2, null]);
  assert.deepStrictEqual([filas[2].apellidos, filas[2].telefono, filas[2].genero, filas[2].nac_dia, filas[2].nac_mes, filas[2].nac_anio], ['Ruiz; de la Torre', '+33612345678', 'f', 12, 3, null]);
  assert.deepStrictEqual([filas[3].nombre, filas[3].apellidos, filas[3].nac_anio], ['Iñaki', 'Etxeberría', 1980]);
  assert.deepStrictEqual([filas[4].nombre, filas[4].apellidos, filas[4].nac_mes], ['Fontanería Paco', '', null]);
  assert.strictEqual(filas.length, 5);
  assert.strictEqual(errores.length, 1);
  assert.ok(!JSON.stringify(filas).includes('No debe entrar'));
});

test('el teléfono se escribe igual en todas las fichas, y dice de qué país es', () => {
  assert.strictEqual(L.telefonoBonito('612345678'), '+34 612 34 56 78');
  assert.strictEqual(L.telefonoBonito('612 34 56 78'), '+34 612 34 56 78');
  assert.strictEqual(L.telefonoBonito('0034 612-345-678'), '+34 612 34 56 78');
  assert.strictEqual(L.telefonoBonito('+34 612 34 56 78'), '+34 612 34 56 78');
  assert.strictEqual(L.telefonoBonito('+33 6 12 34 56 78'), '+33 612345678');
  assert.strictEqual(L.telefonoBonito('+351 912 345 678'), '+351 912345678');
  assert.strictEqual(L.telefonoBonito('ext. 12'), 'ext. 12');       // lo que no se entiende no se toca
  assert.strictEqual(L.telefonoBonito(''), '');
  assert.strictEqual(L.telefonoBonito(L.telefonoBonito('+1 (415) 555-0100')), '+1 4155550100');
  assert.strictEqual(L.paisDelTelefono('612345678').iso, 'ES');
  assert.strictEqual(L.paisDelTelefono('+33 6 12 34 56 78').iso, 'FR');
  assert.strictEqual(L.paisDelTelefono('+351 912 345 678').iso, 'PT');   // 351 y no 35
  assert.strictEqual(L.paisDelTelefono('+44 7700 900123').nombre, 'Reino Unido');
  assert.strictEqual(L.paisDelTelefono(''), null);
});

test('vCard: el correo principal es el marcado como preferido', () => {
  const vcf = ['BEGIN:VCARD', 'VERSION:3.0', 'N:Lasa;Jon;;;', 'EMAIL;type=WORK:trabajo@example.com',
    'EMAIL;type=INTERNET;type=HOME;type=pref:casa@example.com', 'EMAIL:otro@example.com', 'END:VCARD',
    'BEGIN:VCARD', 'VERSION:3.0', 'N:Sanz;Pepa;;;', 'EMAIL:primero@example.com', 'EMAIL:segundo@example.com', 'END:VCARD'].join('\n');
  assert.deepStrictEqual(L.parsearVCard(vcf).filas.map((f) => f.email), ['casa@example.com', 'primero@example.com']);
});
